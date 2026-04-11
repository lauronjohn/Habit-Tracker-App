import { supabase } from './supabaseClient';

export interface Meal {
  id: number;
  type: string;
  name: string;
  cal: string;
  protein: string;
  carbs: string;
  fat: string;
}

export interface DayEntry {
  meals: Meal[];
  gym: boolean | null;
  gymNote: string;
  steps: number;
  weight: number | null;
}

export interface Goals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  steps: number;
}

const storage = {
  async getUser() {
    const { data: { user } } = await supabase.auth.getUser();
    return user;
  },

  async loadAllData(): Promise<Record<string, DayEntry>> {
    const user = await this.getUser();
    if (!user) return {};

    const { data: entries, error } = await supabase
      .from('daily_entries')
      .select('*, meals(*)')
      .eq('user_id', user.id);

    if (error) throw error;
    if (!entries) return {};

    const result: Record<string, DayEntry> = {};
    for (const entry of entries) {
      result[entry.date] = {
        meals: (entry.meals || []).map((m: any) => ({
          id: Number(m.id),
          type: m.type,
          name: m.name,
          cal: String(m.cal),
          protein: String(m.protein),
          carbs: String(m.carbs),
          fat: String(m.fat),
        })),
        gym: entry.gym,
        gymNote: entry.gym_note || '',
        steps: entry.steps || 0,
        weight: entry.weight,
      };
    }
    return result;
  },

  async loadGoals(): Promise<Goals | null> {
    const user = await this.getUser();
    if (!user) return null;

    const { data, error } = await supabase
      .from('goals')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (error || !data) return null;
    return {
      calories: data.calories,
      protein: data.protein,
      carbs: data.carbs,
      fat: data.fat,
      steps: data.steps,
    };
  },

  async ensureDay(date: string): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    await supabase
      .from('daily_entries')
      .upsert({ date, user_id: user.id }, { onConflict: 'date,user_id', ignoreDuplicates: true });
  },

  async upsertDay(date: string, fields: Partial<{ gym: boolean | null; gym_note: string; steps: number; weight: number | null }>): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('daily_entries')
      .upsert({ date, user_id: user.id, ...fields }, { onConflict: 'date,user_id' });
    if (error) throw error;
  },

  async addMeal(date: string, meal: Meal): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    await this.ensureDay(date);
    const { error } = await supabase
      .from('meals')
      .insert({
        id: meal.id,
        user_id: user.id,
        entry_date: date,
        type: meal.type,
        name: meal.name,
        cal: Number(meal.cal) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0,
      });
    if (error) throw error;
  },

  async updateMeal(meal: Meal): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('meals')
      .update({
        type: meal.type,
        name: meal.name,
        cal: Number(meal.cal) || 0,
        protein: Number(meal.protein) || 0,
        carbs: Number(meal.carbs) || 0,
        fat: Number(meal.fat) || 0,
      })
      .eq('id', meal.id)
      .eq('user_id', user.id);
    if (error) throw error;
  },

  async deleteMeal(id: number): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('meals')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);
    if (error) throw error;
  },

  async saveGoals(goals: Goals): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('goals')
      .upsert({ user_id: user.id, ...goals }, { onConflict: 'user_id' });
    if (error) throw error;
  },

  async deleteAllData(): Promise<void> {
    const user = await this.getUser();
    if (!user) return;
    await supabase.from('meals').delete().eq('user_id', user.id);
    await supabase.from('daily_entries').delete().eq('user_id', user.id);
    await supabase.from('goals').delete().eq('user_id', user.id);
  },
};

export default storage;
