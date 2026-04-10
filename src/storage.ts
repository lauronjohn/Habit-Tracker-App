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
  async loadAllData(): Promise<Record<string, DayEntry>> {
    if (!supabase) return {};

    const { data: entries, error } = await supabase
      .from('daily_entries')
      .select('*, meals(*)');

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
    if (!supabase) return null;

    const { data, error } = await supabase
      .from('goals')
      .select('*')
      .eq('id', 1)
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
    if (!supabase) return;
    await supabase
      .from('daily_entries')
      .upsert({ date }, { onConflict: 'date', ignoreDuplicates: true });
  },

  async upsertDay(date: string, fields: Partial<{ gym: boolean | null; gym_note: string; steps: number; weight: number | null }>): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from('daily_entries')
      .upsert({ date, ...fields }, { onConflict: 'date' });
    if (error) throw error;
  },

  async addMeal(date: string, meal: Meal): Promise<void> {
    if (!supabase) return;
    await this.ensureDay(date);
    const { error } = await supabase
      .from('meals')
      .insert({
        id: meal.id,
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
    if (!supabase) return;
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
      .eq('id', meal.id);
    if (error) throw error;
  },

  async deleteMeal(id: number): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from('meals')
      .delete()
      .eq('id', id);
    if (error) throw error;
  },

  async saveGoals(goals: Goals): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase
      .from('goals')
      .upsert({ id: 1, ...goals }, { onConflict: 'id' });
    if (error) throw error;
  },

  async deleteAllData(): Promise<void> {
    if (!supabase) return;
    await supabase.from('meals').delete().neq('id', 0);
    await supabase.from('daily_entries').delete().neq('date', '');
    await supabase.from('goals').delete().eq('id', 1);
  },
};

export default storage;
