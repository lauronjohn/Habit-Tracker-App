import { useState, useEffect, useCallback } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";
import storage from "./storage";
import { supabase } from "./supabaseClient";
import Auth from "./Auth";
import { Session } from "@supabase/supabase-js";

const DEFAULT_GOALS = { calories: 1850, protein: 135, carbs: 180, fat: 60, steps: 8000 };
const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack", "Other"];
const mealColors = { Breakfast: "#f59e0b", Lunch: "#3b82f6", Dinner: "#8b5cf6", Snack: "#ec4899", Other: "#6b7280" };

const getTodayKey = () => new Date().toISOString().split("T")[0];
const formatDate = (s) => new Date(s + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const pct = (v, g) => Math.min(100, Math.round((v / g) * 100));
const defaultDay = () => ({ meals: [], gym: null, gymNote: "", steps: 0, weight: null });

function getMonthDays(year, month) {
  const days = [], total = new Date(year, month + 1, 0).getDate(), first = new Date(year, month, 1).getDay();
  for (let i = 0; i < first; i++) days.push(null);
  for (let d = 1; d <= total; d++) days.push(`${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`);
  return days;
}

const s = {
  app: { background:"#0f0f0f", minHeight:"100vh", color:"#fff", fontFamily:"'Inter',sans-serif", maxWidth:480, margin:"0 auto", paddingBottom:80 },
  header: { padding:"18px 20px 10px", borderBottom:"1px solid #1e1e1e" },
  section: { padding:"14px 18px" },
  card: { background:"#1a1a1a", borderRadius:14, padding:16, marginBottom:12 },
  label: { fontSize:12, color:"#777", marginBottom:5, display:"block" },
  input: { background:"#252525", border:"1px solid #333", borderRadius:8, color:"#fff", padding:"9px 12px", fontSize:13, width:"100%", boxSizing:"border-box" },
  btn: (c="#4ade80") => ({ background:c, color:["#4ade80","#f59e0b","#a78bfa"].includes(c)?"#000":c==="transparent"?"#aaa":"#fff", border:c==="transparent"?"1px solid #333":"none", borderRadius:8, padding:"9px 14px", fontSize:13, fontWeight:600, cursor:"pointer", width:"100%" }),
  row: { display:"flex", gap:8 },
  chip: (a,c="#4ade80") => ({ padding:"6px 13px", borderRadius:20, border:`1px solid ${a?c:"#333"}`, background:a?c+"22":"transparent", color:a?c:"#666", fontSize:12, cursor:"pointer", fontWeight:a?600:400 }),
  tag: (c) => ({ fontSize:10, background:c+"22", color:c, padding:"2px 7px", borderRadius:10, fontWeight:600 }),
  mealItem: { display:"flex", justifyContent:"space-between", alignItems:"center", padding:"9px 0", borderBottom:"1px solid #1e1e1e" },
  h2: { margin:"0 0 12px", fontSize:14, fontWeight:600, color:"#bbb", textTransform:"uppercase", letterSpacing:0.5 },
  nav: { position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:480, background:"#141414", borderTop:"1px solid #1e1e1e", display:"flex", justifyContent:"space-around", padding:"7px 0", zIndex:100 },
  navBtn: (a) => ({ background:"none", border:"none", color:a?"#4ade80":"#555", fontSize:10, cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:2, padding:"4px 6px" }),
  divider: { borderTop:"1px solid #1e1e1e", margin:"10px 0" },
};

function ProgressBar({ val, goal, color, label, unit="" }) {
  return (
    <div style={{ marginBottom:10 }}>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:4 }}>
        <span style={{ color:"#ccc" }}>{label}</span>
        <span style={{ color:"#aaa" }}>{val}{unit} / {goal}{unit}</span>
      </div>
      <div style={{ height:7, background:"#252525", borderRadius:4, overflow:"hidden" }}>
        <div style={{ width:`${pct(val,goal)}%`, height:"100%", background:color, borderRadius:4, transition:"width 0.4s" }} />
      </div>
    </div>
  );
}

function Ring({ p, color, label, val, goal, unit="" }) {
  const r=26, circ=2*Math.PI*r, dash=(p/100)*circ;
  return (
    <div style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
      <svg width={64} height={64} viewBox="0 0 64 64">
        <circle cx={32} cy={32} r={r} fill="none" stroke="#222" strokeWidth={5}/>
        <circle cx={32} cy={32} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
          transform="rotate(-90 32 32)" style={{ transition:"stroke-dasharray 0.5s" }}/>
        <text x={32} y={36} textAnchor="middle" fill="#fff" fontSize={10} fontWeight="bold">{p}%</text>
      </svg>
      <div style={{ fontSize:11, color:"#888" }}>{label}</div>
      <div style={{ fontSize:10, color:"#555" }}>{val}{unit}/{goal}{unit}</div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("Dashboard");
  const [data, setData] = useState({});
  const [goals, setGoals] = useState(DEFAULT_GOALS);
  const [today] = useState(getTodayKey());
  const [mealForm, setMealForm] = useState({ type:"Breakfast", name:"", cal:"", protein:"", carbs:"", fat:"" });
  const [gymNote, setGymNote] = useState("");
  const [stepsInput, setStepsInput] = useState("");
  const [weightInput, setWeightInput] = useState("");
  const [calMonth, setCalMonth] = useState({ year:new Date().getFullYear(), month:new Date().getMonth() });
  const [goalsForm, setGoalsForm] = useState({ ...DEFAULT_GOALS });
  const [editingMeal, setEditingMeal] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [session, setSession] = useState<Session | null>(null);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2000); };

  // Auth Listener
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (!session) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (!session) {
        setData({});
        setGoals(DEFAULT_GOALS);
        setGymNote(""); 
        setStepsInput(""); 
        setWeightInput("");
        setGoalsForm(DEFAULT_GOALS);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Load from Supabase
  useEffect(() => {
    if (!session) return;
    setLoading(true);

    (async () => {
      if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
        setError("Supabase configuration is missing. Please check your environment variables.");
        setLoading(false);
        return;
      }

      try {
        const [allData, savedGoals] = await Promise.all([
          storage.loadAllData(),
          storage.loadGoals(),
        ]);
        
        setData(allData || {});
        const t = (allData || {})[getTodayKey()];
        if (t) { 
          setGymNote(t.gymNote||""); 
          setStepsInput(t.steps||""); 
          setWeightInput(t.weight||""); 
        } else {
          setGymNote(""); 
          setStepsInput(""); 
          setWeightInput("");
        }

        if (savedGoals) {
          setGoals(savedGoals); 
          setGoalsForm(savedGoals);
        } else {
          setGoals(DEFAULT_GOALS);
          setGoalsForm(DEFAULT_GOALS);
        }
      } catch(e) { 
        console.error("Failed to load data:", e); 
        setError("Failed to load data from Supabase. Make sure your database tables are set up correctly.");
      }
      setLoading(false);
    })();
  }, [session]);

  const persistGoals = useCallback(async (ng) => {
    setGoals(ng);
    try { await storage.saveGoals(ng); } catch(e) { console.error("Failed to save goals:", e); }
  }, []);

  const getDay = (k=today) => data[k] || defaultDay();
  const updateDayLocal = (k, fn) => {
    const cur = getDay(k);
    const updated = fn(cur);
    setData(prev => ({ ...prev, [k]: updated }));
    return updated;
  };

  const td = getDay();
  const totalCal = td.meals.reduce((s,m)=>s+Number(m.cal||0),0);
  const totalProtein = td.meals.reduce((s,m)=>s+Number(m.protein||0),0);
  const totalCarbs = td.meals.reduce((s,m)=>s+Number(m.carbs||0),0);
  const totalFat = td.meals.reduce((s,m)=>s+Number(m.fat||0),0);
  const calsLeft = goals.calories - totalCal;

  const addMeal = () => {
    if (!mealForm.name||!mealForm.cal) return;
    const meal = { ...mealForm, id: Date.now() };
    updateDayLocal(today, d=>({ ...d, meals:[...d.meals, meal] }));
    storage.addMeal(today, meal).catch(e => console.error("Failed to add meal:", e));
    setMealForm({ type:"Breakfast", name:"", cal:"", protein:"", carbs:"", fat:"" });
    showToast("Meal added ✓");
  };

  const deleteMeal = (id) => {
    updateDayLocal(today, d=>({ ...d, meals:d.meals.filter(m=>m.id!==id) }));
    storage.deleteMeal(id).catch(e => console.error("Failed to delete meal:", e));
    showToast("Meal removed");
  };

  const startEditMeal = (meal) => setEditingMeal({ ...meal });
  const saveEditMeal = () => {
    if (!editingMeal) return;
    updateDayLocal(today, d=>({ ...d, meals:d.meals.map(m=>m.id===editingMeal.id?editingMeal:m) }));
    storage.updateMeal(editingMeal).catch(e => console.error("Failed to update meal:", e));
    setEditingMeal(null); showToast("Meal updated ✓");
  };

  const saveGym = (val) => {
    updateDayLocal(today, d=>({ ...d, gym:val, gymNote }));
    storage.upsertDay(today, { gym: val, gym_note: gymNote }).catch(e => console.error(e));
    showToast(val ? "Gym checked in! 💪" : "Rest day logged");
  };
  const saveGymNote = () => {
    updateDayLocal(today, d=>({ ...d, gymNote }));
    storage.upsertDay(today, { gym_note: gymNote }).catch(e => console.error(e));
    showToast("Note saved ✓");
  };
  const saveSteps = () => {
    updateDayLocal(today, d=>({ ...d, steps:Number(stepsInput)||0 }));
    storage.upsertDay(today, { steps: Number(stepsInput)||0 }).catch(e => console.error(e));
    showToast("Steps saved ✓");
  };
  const saveWeight = () => {
    updateDayLocal(today, d=>({ ...d, weight:parseFloat(weightInput)||null }));
    storage.upsertDay(today, { weight: parseFloat(weightInput)||null }).catch(e => console.error(e));
    showToast("Weight saved ✓");
  };

  const applyGoals = () => {
    const ng = { calories:Number(goalsForm.calories)||goals.calories, protein:Number(goalsForm.protein)||goals.protein, carbs:Number(goalsForm.carbs)||goals.carbs, fat:Number(goalsForm.fat)||goals.fat, steps:Number(goalsForm.steps)||goals.steps };
    persistGoals(ng); showToast("Goals updated ✓");
  };

  const resetAll = async () => {
    try {
      await storage.deleteAllData();
    } catch(e) { console.error("Failed to reset:", e); }
    setData({});
    setGoals(DEFAULT_GOALS);
    setGoalsForm(DEFAULT_GOALS);
    setGymNote(""); setStepsInput(""); setWeightInput("");
    setConfirmReset(false);
    showToast("All data reset ✓");
    setTab("Dashboard");
  };

  const gymStreak = (() => {
    let streak=0;
    const keys=Object.keys(data).sort().reverse();
    for (const k of keys) { if (data[k]?.gym===true) streak++; else break; }
    return streak;
  })();

  const last14 = (() => {
    const days=[];
    for (let i=13;i>=0;i--) {
      const d=new Date(); d.setDate(d.getDate()-i);
      const key=d.toISOString().split("T")[0];
      const day=data[key]||defaultDay();
      const cal=day.meals.reduce((s,m)=>s+Number(m.cal||0),0);
      const protein=day.meals.reduce((s,m)=>s+Number(m.protein||0),0);
      days.push({ date:d.toLocaleDateString("en-US",{month:"short",day:"numeric"}), Calories:cal||null, Protein:protein||null, Steps:day.steps||null, Gym:day.gym===true?1:0, Weight:day.weight||null });
    }
    return days;
  })();

  const calDays = getMonthDays(calMonth.year, calMonth.month);
  const calMonthName = new Date(calMonth.year, calMonth.month).toLocaleDateString("en-US",{month:"long",year:"numeric"});
  const ttStyle = { contentStyle:{background:"#1e1e1e",border:"none",borderRadius:8,fontSize:12}, labelStyle:{color:"#aaa"} };

  const navItems = [
    {label:"Home",icon:"🏠",tab:"Dashboard"},
    {label:"Meals",icon:"🥗",tab:"Log Meals"},
    {label:"Gym",icon:"💪",tab:"Gym"},
    {label:"Progress",icon:"📈",tab:"Progress"},
    {label:"Calendar",icon:"📅",tab:"Calendar"},
    {label:"Settings",icon:"⚙️",tab:"Settings"},
  ];

  if (loading) return (
    <div style={{ ...s.app, display:"flex", alignItems:"center", justifyContent:"center", minHeight:"100vh", background:"#0f0f0f" }}>
      <div style={{ color:"#555", fontSize:14 }}>Loading tracker...</div>
    </div>
  );

  if (error) return (
    <div style={{ ...s.app, display:"flex", alignItems:"center", justifyContent:"center", minHeight:"100vh", background:"#0f0f0f", padding:20, textAlign:"center" }}>
      <div>
        <div style={{ fontSize:40, marginBottom:20 }}>⚠️</div>
        <div style={{ color:"#f87171", fontSize:16, fontWeight:600, marginBottom:10 }}>Connection Error</div>
        <div style={{ color:"#888", fontSize:14, lineHeight:1.5 }}>{error}</div>
        <button style={{ ...s.btn("#252525"), color:"#fff", marginTop:20, width:"auto", padding:"10px 20px" }} onClick={() => window.location.reload()}>
          Try Again
        </button>
      </div>
    </div>
  );

  if (!session) return <Auth />;

  return (
    <div style={s.app}>
      {/* Toast */}
      {toast && (
        <div style={{ position:"fixed", top:16, left:"50%", transform:"translateX(-50%)", background:"#4ade80", color:"#000", padding:"8px 18px", borderRadius:20, fontSize:13, fontWeight:600, zIndex:999, whiteSpace:"nowrap" }}>
          {toast}
        </div>
      )}

      <div style={s.header}>
        <div style={{ fontSize:18, fontWeight:700, letterSpacing:-0.5 }}>Daily Tracker</div>
        <div style={{ fontSize:12, color:"#555", marginTop:1 }}>{formatDate(today)}</div>
      </div>

      {/* DASHBOARD */}
      {tab==="Dashboard" && (
        <div style={s.section}>
          <div style={{ ...s.card, textAlign:"center", padding:"22px 16px" }}>
            <div style={{ fontSize:12, color:"#666", textTransform:"uppercase", letterSpacing:1, marginBottom:6 }}>Calories Remaining</div>
            <div style={{ fontSize:64, fontWeight:800, lineHeight:1, color: calsLeft<0?"#f87171":calsLeft<200?"#f59e0b":"#4ade80", letterSpacing:-2 }}>
              {calsLeft<0?"+"+Math.abs(calsLeft):calsLeft}
            </div>
            <div style={{ fontSize:12, color:"#555", marginTop:4 }}>
              {calsLeft<0?`${Math.abs(calsLeft)} kcal over goal`:`of ${goals.calories} kcal · ${totalCal} eaten`}
            </div>
            <div style={{ height:6, background:"#222", borderRadius:3, marginTop:14, overflow:"hidden" }}>
              <div style={{ width:`${pct(totalCal,goals.calories)}%`, height:"100%", background:calsLeft<0?"#f87171":"#4ade80", borderRadius:3, transition:"width 0.4s" }}/>
            </div>
          </div>

          <div style={s.card}>
            <div style={s.h2}>Macros</div>
            <div style={{ display:"flex", justifyContent:"space-around" }}>
              <Ring p={pct(totalProtein,goals.protein)} color="#60a5fa" label="Protein" val={totalProtein} goal={goals.protein} unit="g"/>
              <Ring p={pct(totalCarbs,goals.carbs)} color="#f59e0b" label="Carbs" val={totalCarbs} goal={goals.carbs} unit="g"/>
              <Ring p={pct(totalFat,goals.fat)} color="#f87171" label="Fat" val={totalFat} goal={goals.fat} unit="g"/>
            </div>
          </div>

          <div style={{ ...s.row, marginBottom:12 }}>
            <div style={{ ...s.card, flex:1, marginBottom:0, textAlign:"center" }}>
              <div style={{ fontSize:26 }}>{td.gym===true?"✅":td.gym===false?"❌":"❓"}</div>
              <div style={{ fontSize:11, color:"#666", marginTop:3 }}>Gym</div>
              <div style={{ fontSize:12, fontWeight:700, color:"#4ade80", marginTop:2 }}>🔥 {gymStreak}d</div>
            </div>
            <div style={{ ...s.card, flex:1, marginBottom:0, textAlign:"center" }}>
              <div style={{ fontSize:18, fontWeight:700 }}>{(td.steps||0).toLocaleString()}</div>
              <div style={{ fontSize:11, color:"#666", marginTop:2 }}>/ {goals.steps.toLocaleString()} steps</div>
              <div style={{ height:4, background:"#252525", borderRadius:2, marginTop:6, overflow:"hidden" }}>
                <div style={{ width:`${pct(td.steps||0,goals.steps)}%`, height:"100%", background:"#a78bfa", borderRadius:2 }}/>
              </div>
            </div>
            <div style={{ ...s.card, flex:1, marginBottom:0, textAlign:"center" }}>
              <div style={{ fontSize:20, fontWeight:700, color:"#fb923c" }}>{td.weight?td.weight+"kg":"—"}</div>
              <div style={{ fontSize:11, color:"#666", marginTop:3 }}>Weight</div>
            </div>
          </div>

          <div style={s.card}>
            <div style={s.h2}>Today's Meals</div>
            {td.meals.length===0
              ? <div style={{ color:"#444", fontSize:13 }}>No meals logged yet.</div>
              : td.meals.map(m=>(
                <div key={m.id} style={s.mealItem}>
                  <div>
                    <span style={s.tag(mealColors[m.type]||"#6b7280")}>{m.type}</span>
                    <span style={{ marginLeft:8, fontSize:13 }}>{m.name}</span>
                  </div>
                  <span style={{ fontSize:13, color:"#4ade80", fontWeight:600 }}>{m.cal} kcal</span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* LOG MEALS */}
      {tab==="Log Meals" && (
        <div style={s.section}>
          {editingMeal && (
            <div style={{ ...s.card, border:"1px solid #4ade8044" }}>
              <div style={{ ...s.h2, color:"#4ade80" }}>Edit Meal</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:10 }}>
                {MEAL_TYPES.map(t=><div key={t} style={s.chip(editingMeal.type===t,mealColors[t])} onClick={()=>setEditingMeal(e=>({...e,type:t}))}>{t}</div>)}
              </div>
              <label style={s.label}>Food Name</label>
              <input style={{...s.input,marginBottom:8}} value={editingMeal.name} onChange={e=>setEditingMeal(m=>({...m,name:e.target.value}))}/>
              <div style={{...s.row,marginBottom:8}}>
                <div style={{flex:1}}><label style={s.label}>Calories</label><input style={s.input} type="number" value={editingMeal.cal} onChange={e=>setEditingMeal(m=>({...m,cal:e.target.value}))}/></div>
                <div style={{flex:1}}><label style={s.label}>Protein (g)</label><input style={s.input} type="number" value={editingMeal.protein} onChange={e=>setEditingMeal(m=>({...m,protein:e.target.value}))}/></div>
              </div>
              <div style={{...s.row,marginBottom:10}}>
                <div style={{flex:1}}><label style={s.label}>Carbs (g)</label><input style={s.input} type="number" value={editingMeal.carbs} onChange={e=>setEditingMeal(m=>({...m,carbs:e.target.value}))}/></div>
                <div style={{flex:1}}><label style={s.label}>Fat (g)</label><input style={s.input} type="number" value={editingMeal.fat} onChange={e=>setEditingMeal(m=>({...m,fat:e.target.value}))}/></div>
              </div>
              <div style={s.row}>
                <button style={{...s.btn("#4ade80"),flex:1}} onClick={saveEditMeal}>Save Changes</button>
                <button style={{...s.btn("transparent"),flex:1}} onClick={()=>setEditingMeal(null)}>Cancel</button>
              </div>
            </div>
          )}

          <div style={s.card}>
            <div style={s.h2}>Add Meal</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:10 }}>
              {MEAL_TYPES.map(t=><div key={t} style={s.chip(mealForm.type===t,mealColors[t])} onClick={()=>setMealForm(f=>({...f,type:t}))}>{t}</div>)}
            </div>
            <label style={s.label}>Food Name</label>
            <input style={{...s.input,marginBottom:8}} placeholder="e.g. Chicken & Rice" value={mealForm.name} onChange={e=>setMealForm(f=>({...f,name:e.target.value}))}/>
            <div style={{...s.row,marginBottom:8}}>
              <div style={{flex:1}}><label style={s.label}>Calories</label><input style={s.input} type="number" placeholder="kcal" value={mealForm.cal} onChange={e=>setMealForm(f=>({...f,cal:e.target.value}))}/></div>
              <div style={{flex:1}}><label style={s.label}>Protein (g)</label><input style={s.input} type="number" placeholder="g" value={mealForm.protein} onChange={e=>setMealForm(f=>({...f,protein:e.target.value}))}/></div>
            </div>
            <div style={{...s.row,marginBottom:12}}>
              <div style={{flex:1}}><label style={s.label}>Carbs (g)</label><input style={s.input} type="number" placeholder="g" value={mealForm.carbs} onChange={e=>setMealForm(f=>({...f,carbs:e.target.value}))}/></div>
              <div style={{flex:1}}><label style={s.label}>Fat (g)</label><input style={s.input} type="number" placeholder="g" value={mealForm.fat} onChange={e=>setMealForm(f=>({...f,fat:e.target.value}))}/></div>
            </div>
            <button style={s.btn()} onClick={addMeal}>+ Add Meal</button>
          </div>

          <div style={s.card}>
            <div style={s.h2}>Today's Log</div>
            <ProgressBar val={totalCal} goal={goals.calories} color="#4ade80" label="Calories" unit=" kcal"/>
            <ProgressBar val={totalProtein} goal={goals.protein} color="#60a5fa" label="Protein" unit="g"/>
            <ProgressBar val={totalCarbs} goal={goals.carbs} color="#f59e0b" label="Carbs" unit="g"/>
            <ProgressBar val={totalFat} goal={goals.fat} color="#f87171" label="Fat" unit="g"/>
            <div style={s.divider}/>
            {td.meals.length===0
              ? <div style={{color:"#444",fontSize:13}}>No meals yet.</div>
              : td.meals.map(m=>(
                <div key={m.id} style={s.mealItem}>
                  <div>
                    <span style={s.tag(mealColors[m.type]||"#6b7280")}>{m.type}</span>
                    <span style={{marginLeft:8,fontSize:13}}>{m.name}</span>
                    <div style={{fontSize:11,color:"#555",marginTop:2}}>P:{m.protein||0}g · C:{m.carbs||0}g · F:{m.fat||0}g</div>
                  </div>
                  <div style={{display:"flex",alignItems:"center",gap:8}}>
                    <span style={{fontSize:13,color:"#4ade80",fontWeight:600}}>{m.cal} kcal</span>
                    <button onClick={()=>startEditMeal(m)} style={{background:"none",border:"none",color:"#60a5fa",cursor:"pointer",fontSize:14}}>✏️</button>
                    <button onClick={()=>deleteMeal(m.id)} style={{background:"none",border:"none",color:"#555",cursor:"pointer",fontSize:14}}>✕</button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* GYM */}
      {tab==="Gym" && (
        <div style={s.section}>
          <div style={s.card}>
            <div style={s.h2}>Gym Today?</div>
            <div style={s.row}>
              <button style={{...s.btn(td.gym===true?"#4ade80":"transparent"),flex:1}} onClick={()=>saveGym(true)}>✅ Yes</button>
              <button style={{...s.btn(td.gym===false?"#f87171":"transparent"),flex:1,color:td.gym===false?"#000":"#aaa"}} onClick={()=>saveGym(false)}>❌ No</button>
            </div>
          </div>
          <div style={s.card}>
            <label style={s.label}>Session Note</label>
            <input style={{...s.input,marginBottom:10}} placeholder="e.g. Push day, leg day, rest..." value={gymNote} onChange={e=>setGymNote(e.target.value)}/>
            <button style={s.btn("#60a5fa")} onClick={saveGymNote}>Save Note</button>
          </div>
          <div style={{...s.row,marginBottom:12}}>
            <div style={{...s.card,flex:1,marginBottom:0}}>
              <label style={s.label}>Steps Today</label>
              <input style={{...s.input,marginBottom:8}} type="number" placeholder={goals.steps} value={stepsInput} onChange={e=>setStepsInput(e.target.value)}/>
              <button style={s.btn("#a78bfa")} onClick={saveSteps}>Save</button>
            </div>
            <div style={{...s.card,flex:1,marginBottom:0}}>
              <label style={s.label}>Body Weight (kg)</label>
              <input style={{...s.input,marginBottom:8}} type="number" step="0.1" placeholder="e.g. 72.5" value={weightInput} onChange={e=>setWeightInput(e.target.value)}/>
              <button style={s.btn("#fb923c")} onClick={saveWeight}>Save</button>
            </div>
          </div>
          <div style={{...s.card,textAlign:"center"}}>
            <div style={{fontSize:42}}>🔥</div>
            <div style={{fontSize:40,fontWeight:800,color:"#4ade80"}}>{gymStreak}</div>
            <div style={{fontSize:13,color:"#666"}}>Day Gym Streak</div>
          </div>
        </div>
      )}

      {/* PROGRESS */}
      {tab==="Progress" && (
        <div style={s.section}>
          <div style={s.card}>
            <div style={s.h2}>Calories — 14 Days</div>
            <ResponsiveContainer width="100%" height={170}>
              <LineChart data={last14}>
                <XAxis dataKey="date" tick={{fill:"#555",fontSize:9}} interval={2}/>
                <YAxis tick={{fill:"#555",fontSize:9}} domain={[0,"auto"]}/>
                <Tooltip {...ttStyle}/>
                <Line type="monotone" dataKey="Calories" stroke="#4ade80" strokeWidth={2} dot={{r:3}} connectNulls={false}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Protein — 14 Days</div>
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={last14}>
                <XAxis dataKey="date" tick={{fill:"#555",fontSize:9}} interval={2}/>
                <YAxis tick={{fill:"#555",fontSize:9}}/>
                <Tooltip {...ttStyle}/>
                <Line type="monotone" dataKey="Protein" stroke="#60a5fa" strokeWidth={2} dot={{r:3}} connectNulls={false}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Body Weight — 14 Days</div>
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={last14}>
                <XAxis dataKey="date" tick={{fill:"#555",fontSize:9}} interval={2}/>
                <YAxis tick={{fill:"#555",fontSize:9}} domain={["auto","auto"]}/>
                <Tooltip {...ttStyle}/>
                <Line type="monotone" dataKey="Weight" stroke="#fb923c" strokeWidth={2} dot={{r:3}} connectNulls={false}/>
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Steps — 14 Days</div>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={last14}>
                <XAxis dataKey="date" tick={{fill:"#555",fontSize:9}} interval={2}/>
                <YAxis tick={{fill:"#555",fontSize:9}}/>
                <Tooltip {...ttStyle}/>
                <Bar dataKey="Steps" fill="#a78bfa" radius={[3,3,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Gym Consistency</div>
            <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
              {last14.map((d,i)=>(
                <div key={i} style={{textAlign:"center",width:34}}>
                  <div style={{width:30,height:30,borderRadius:7,background:d.Gym?"#4ade8022":"#1e1e1e",border:`1px solid ${d.Gym?"#4ade80":"#2a2a2a"}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13}}>
                    {d.Gym?"💪":"·"}
                  </div>
                  <div style={{fontSize:9,color:"#444",marginTop:2}}>{d.date.split(" ")[1]}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CALENDAR */}
      {tab==="Calendar" && (
        <div style={s.section}>
          <div style={s.card}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <button onClick={()=>setCalMonth(m=>{const d=new Date(m.year,m.month-1);return{year:d.getFullYear(),month:d.getMonth()};})} style={{background:"none",border:"none",color:"#aaa",fontSize:20,cursor:"pointer"}}>‹</button>
              <div style={{fontWeight:600,fontSize:14}}>{calMonthName}</div>
              <button onClick={()=>setCalMonth(m=>{const d=new Date(m.year,m.month+1);return{year:d.getFullYear(),month:d.getMonth()};})} style={{background:"none",border:"none",color:"#aaa",fontSize:20,cursor:"pointer"}}>›</button>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:4,textAlign:"center"}}>
              {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d=><div key={d} style={{fontSize:10,color:"#555",paddingBottom:4}}>{d}</div>)}
              {calDays.map((day,i)=>{
                if(!day) return <div key={i}/>;
                const d=data[day];
                const isT=day===today;
                const gymDone=d?.gym===true;
                const cal=d?d.meals.reduce((s,m)=>s+Number(m.cal||0),0):0;
                const calOk=cal>=goals.calories*0.8;
                return (
                  <div key={day} style={{padding:"4px 2px",borderRadius:7,background:isT?"#4ade8022":"transparent",border:`1px solid ${isT?"#4ade8066":"transparent"}`}}>
                    <div style={{fontSize:12,color:isT?"#4ade80":"#ccc"}}>{new Date(day+"T00:00:00").getDate()}</div>
                    <div style={{fontSize:9,marginTop:1}}>{gymDone?"💪":d?.gym===false?"·":""}{calOk?"🟢":d?.meals?.length>0?"🟡":""}</div>
                  </div>
                );
              })}
            </div>
            <div style={{display:"flex",gap:10,marginTop:10,fontSize:11,color:"#555",flexWrap:"wrap"}}>
              <span>💪 Gym</span><span>🟢 Cal ≥80%</span><span>🟡 Partial</span>
            </div>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Recent History</div>
            {Object.keys(data).sort().reverse().slice(0,14).map(key=>{
              const d=data[key];
              const cal=d.meals.reduce((s,m)=>s+Number(m.cal||0),0);
              const protein=d.meals.reduce((s,m)=>s+Number(m.protein||0),0);
              return (
                <div key={key} style={s.mealItem}>
                  <div>
                    <div style={{fontSize:13,fontWeight:600}}>{formatDate(key)}</div>
                    <div style={{fontSize:11,color:"#555",marginTop:2}}>{cal} kcal · {protein}g P · {(d.steps||0).toLocaleString()} steps{d.weight?` · ${d.weight}kg`:""}</div>
                    {d.gymNote&&<div style={{fontSize:11,color:"#666",fontStyle:"italic"}}>{d.gymNote}</div>}
                  </div>
                  <div style={{fontSize:18}}>{d.gym===true?"✅":d.gym===false?"❌":"❓"}</div>
                </div>
              );
            })}
            {Object.keys(data).length===0&&<div style={{color:"#444",fontSize:13}}>No history yet.</div>}
          </div>
        </div>
      )}

      {/* SETTINGS */}
      {tab==="Settings" && (
        <div style={s.section}>
          <div style={s.card}>
            <div style={s.h2}>Daily Goals</div>
            {[
              {key:"calories",label:"Calorie Goal (kcal)"},
              {key:"protein",label:"Protein Goal (g)"},
              {key:"carbs",label:"Carbs Goal (g)"},
              {key:"fat",label:"Fat Goal (g)"},
              {key:"steps",label:"Daily Steps Goal"},
            ].map(({key,label})=>(
              <div key={key} style={{marginBottom:10}}>
                <label style={s.label}>{label}</label>
                <input style={s.input} type="number" value={goalsForm[key]} onChange={e=>setGoalsForm(f=>({...f,[key]:e.target.value}))}/>
              </div>
            ))}
            <button style={s.btn()} onClick={applyGoals}>Save Goals</button>
          </div>
          <div style={s.card}>
            <div style={s.h2}>Current Goals</div>
            {[
              {label:"Calories",val:goals.calories,unit:"kcal",color:"#4ade80"},
              {label:"Protein",val:goals.protein,unit:"g",color:"#60a5fa"},
              {label:"Carbs",val:goals.carbs,unit:"g",color:"#f59e0b"},
              {label:"Fat",val:goals.fat,unit:"g",color:"#f87171"},
              {label:"Steps",val:goals.steps,unit:"steps",color:"#a78bfa"},
            ].map(({label,val,unit,color})=>(
              <div key={label} style={{display:"flex",justifyContent:"space-between",padding:"7px 0",borderBottom:"1px solid #1e1e1e"}}>
                <span style={{fontSize:13,color:"#aaa"}}>{label}</span>
                <span style={{fontSize:13,fontWeight:600,color}}>{val} {unit}</span>
              </div>
            ))}
          </div>
          <div style={s.card}>
            <div style={s.h2}>Danger Zone</div>
            <p style={{fontSize:12,color:"#555",marginTop:0,marginBottom:12}}>Account: {session?.user?.email}</p>
            <button style={{...s.btn("transparent"),marginBottom:12}} onClick={() => supabase.auth.signOut()}>Sign Out</button>
            <p style={{fontSize:12,color:"#555",marginTop:0,marginBottom:12}}>This will permanently delete all your logged meals, gym sessions, and body weight data.</p>
            {!confirmReset ? (
              <button style={s.btn("#f87171")} onClick={()=>setConfirmReset(true)}>🗑 Reset All Data</button>
            ) : (
              <>
                <div style={{background:"#f8717122",border:"1px solid #f8717155",borderRadius:10,padding:"12px 14px",marginBottom:10}}>
                  <div style={{fontSize:13,fontWeight:600,color:"#f87171",marginBottom:4}}>Are you sure?</div>
                  <div style={{fontSize:12,color:"#aaa"}}>All meals, gym logs, weight entries, and history will be permanently deleted. This cannot be undone.</div>
                </div>
                <div style={s.row}>
                  <button style={{...s.btn("#f87171"),flex:1}} onClick={resetAll}>Yes, delete everything</button>
                  <button style={{...s.btn("transparent"),flex:1}} onClick={()=>setConfirmReset(false)}>Cancel</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <nav style={s.nav}>
        {navItems.map(n=>(
          <button key={n.tab} style={s.navBtn(tab===n.tab)} onClick={()=>setTab(n.tab)}>
            <span style={{fontSize:17}}>{n.icon}</span>
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
