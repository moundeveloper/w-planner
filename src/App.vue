<script setup lang="ts">
import Neutralino from "@neutralinojs/lib";
import { computed, onMounted, reactive, ref, watch } from "vue";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  Dumbbell,
  Flame,
  Library,
  Pencil,
  Plus,
  Repeat2,
  Save,
  Sparkles,
  Timer,
  Trash2,
  TrendingUp,
  X
} from "@lucide/vue";
import CustomSelect, { type SelectOption } from "./components/CustomSelect.vue";
import appLogo from "./assets/logo.svg";

type UnitType = "reps" | "seconds" | "minutes";
type LoadType = "bodyweight" | "weights";
type WorkoutSection = "warmup" | "main" | "stretch";
type Trend = "improved" | "regressed" | "steady" | "new";

interface Exercise {
  id: string;
  name: string;
  muscleGroups: string[];
  loadType: LoadType;
  unit: UnitType;
  defaultSets: number;
  defaultTarget: number;
  defaultWeight: number;
}

interface WorkoutItem {
  id: string;
  exerciseId: string;
  section: WorkoutSection;
  sets: number;
  target: number;
  unit: UnitType;
  weight: number;
}

interface Workout {
  id: string;
  name: string;
  focus: string;
  days: string[];
  repeatWeekly: boolean;
  items: WorkoutItem[];
}

interface CompletedSet {
  target: number;
  actual: number;
  weight: number;
}

interface SessionEntry {
  itemId: string;
  exerciseId: string;
  section: WorkoutSection;
  unit: UnitType;
  sets: CompletedSet[];
  score: number;
}

interface SessionLog {
  id: string;
  workoutId: string;
  workoutName: string;
  date: string;
  entries: SessionEntry[];
}

interface AppState {
  muscleGroups: string[];
  exercises: Exercise[];
  workouts: Workout[];
  sessions: SessionLog[];
}

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday"
];
const sections: Array<{ id: WorkoutSection; label: string }> = [
  { id: "warmup", label: "Warm up" },
  { id: "main", label: "Main" },
  { id: "stretch", label: "Stretch" }
];

const sectionLabels: Record<WorkoutSection, string> = {
  warmup: "Warm up",
  main: "Main",
  stretch: "Stretch"
};

const defaultMuscleGroups = [
  "Chest",
  "Back",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Core",
  "Glutes",
  "Quads",
  "Hamstrings",
  "Calves",
  "Mobility"
];

const starterExercises: Exercise[] = [
  {
    id: "ex-pushup",
    name: "Push-ups",
    muscleGroups: ["Chest", "Triceps", "Core"],
    loadType: "bodyweight",
    unit: "reps",
    defaultSets: 3,
    defaultTarget: 12,
    defaultWeight: 0
  },
  {
    id: "ex-squat",
    name: "Goblet Squat",
    muscleGroups: ["Quads", "Glutes", "Core"],
    loadType: "weights",
    unit: "reps",
    defaultSets: 4,
    defaultTarget: 10,
    defaultWeight: 16
  },
  {
    id: "ex-plank",
    name: "Forearm Plank",
    muscleGroups: ["Core", "Shoulders"],
    loadType: "bodyweight",
    unit: "seconds",
    defaultSets: 3,
    defaultTarget: 45,
    defaultWeight: 0
  },
  {
    id: "ex-hip",
    name: "Hip Flexor Stretch",
    muscleGroups: ["Mobility", "Glutes"],
    loadType: "bodyweight",
    unit: "seconds",
    defaultSets: 2,
    defaultTarget: 40,
    defaultWeight: 0
  }
];

const starterWorkouts: Workout[] = [
  {
    id: "wo-balanced",
    name: "Full Body Strength",
    focus: "Strength base with mobility finish",
    days: ["Monday", "Wednesday", "Friday"],
    repeatWeekly: true,
    items: [
      {
        id: "wi-plank",
        exerciseId: "ex-plank",
        section: "warmup",
        sets: 2,
        target: 30,
        unit: "seconds",
        weight: 0
      },
      {
        id: "wi-squat",
        exerciseId: "ex-squat",
        section: "main",
        sets: 4,
        target: 10,
        unit: "reps",
        weight: 16
      },
      {
        id: "wi-pushup",
        exerciseId: "ex-pushup",
        section: "main",
        sets: 3,
        target: 12,
        unit: "reps",
        weight: 0
      },
      {
        id: "wi-hip",
        exerciseId: "ex-hip",
        section: "stretch",
        sets: 2,
        target: 40,
        unit: "seconds",
        weight: 0
      }
    ]
  }
];

const SETTINGS_FOLDER = "NebulaWorkouts";
const SETTINGS_FILE = "settings.json";
const fallbackState: AppState = {
  muscleGroups: defaultMuscleGroups,
  exercises: starterExercises,
  workouts: starterWorkouts,
  sessions: []
};

function makeId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function cloneState(value: AppState): AppState {
  return JSON.parse(JSON.stringify(value)) as AppState;
}

const isNeutralino = () =>
  typeof (globalThis as { NL_MODE?: string }).NL_MODE === "string";

function normalizeState(
  parsed: Partial<AppState> | null | undefined
): AppState {
  if (!parsed) return cloneState(fallbackState);

  const workouts = parsed.workouts?.length
    ? parsed.workouts
    : fallbackState.workouts;
  return {
    muscleGroups: parsed.muscleGroups?.length
      ? parsed.muscleGroups
      : fallbackState.muscleGroups,
    exercises: parsed.exercises?.length
      ? parsed.exercises
      : fallbackState.exercises,
    workouts: workouts.map((workout) => ({
      ...workout,
      name:
        workout.name === "Pastel Full Body"
          ? "Full Body Strength"
          : workout.name
    })),
    sessions: parsed.sessions ?? []
  };
}

async function ensureNativeSettingsFile() {
  const configPath = await Neutralino.os.getPath("config");
  const settingsDir = await Neutralino.filesystem.getJoinedPath(
    configPath,
    SETTINGS_FOLDER
  );

  try {
    const stats = await Neutralino.filesystem.getStats(settingsDir);
    if (!stats.isDirectory)
      throw new Error("Nebula settings path exists and is not a folder.");
  } catch {
    await Neutralino.filesystem.createDirectory(settingsDir);
  }

  return Neutralino.filesystem.getJoinedPath(settingsDir, SETTINGS_FILE);
}

async function loadStateFromSettings(): Promise<AppState> {
  try {
    if (isNeutralino()) {
      const settingsPath = await ensureNativeSettingsFile();
      const raw = await Neutralino.filesystem.readFile(settingsPath);
      return normalizeState(JSON.parse(raw) as Partial<AppState>);
    }

    const response = await fetch("/api/settings");
    if (!response.ok) throw new Error("Unable to read settings file.");
    return normalizeState((await response.json()) as Partial<AppState> | null);
  } catch {
    return cloneState(fallbackState);
  }
}

async function saveStateToSettings(value: AppState) {
  const payload = JSON.parse(JSON.stringify(value)) as AppState;

  if (isNeutralino()) {
    const settingsPath = await ensureNativeSettingsFile();
    await Neutralino.filesystem.writeFile(
      settingsPath,
      `${JSON.stringify(payload, null, 2)}\n`
    );
    return;
  }

  await fetch("/api/settings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

const state = reactive<AppState>(cloneState(fallbackState));
const settingsLoaded = ref(false);
const settingsError = ref("");
const isSavingSettings = ref(false);

async function persistStateNow() {
  if (!settingsLoaded.value) return;

  try {
    isSavingSettings.value = true;
    settingsError.value = "";
    await saveStateToSettings(state);
  } catch (error) {
    settingsError.value =
      error instanceof Error ? error.message : "Unable to save settings.";
    console.error("Unable to save Nebula settings.", error);
  } finally {
    isSavingSettings.value = false;
  }
}
const activeTab = ref<"plan" | "library" | "progress">("plan");
const planTab = ref<"today" | "workouts">("today");
const selectedWorkoutId = ref(state.workouts[0]?.id ?? "");
const quickWorkoutId = ref(state.workouts[0]?.id ?? "");
const workoutSearch = ref("");
const exerciseSearch = ref("");
const showCreateWorkoutModal = ref(false);
const showCreateExerciseModal = ref(false);
const editingExerciseId = ref("");
const selectedProgressExerciseId = ref(state.exercises[0]?.id ?? "");
const progressMetric = ref<"score" | "actual" | "weight">("score");

const exerciseForm = reactive({
  name: "",
  muscleGroups: [] as string[],
  customMuscle: "",
  loadType: "bodyweight" as LoadType,
  unit: "reps" as UnitType,
  defaultSets: 3,
  defaultTarget: 10,
  defaultWeight: 0
});

const workoutForm = reactive({
  name: "",
  focus: "",
  days: [] as string[],
  repeatWeekly: true,
  selectedExerciseId: starterExercises[0]?.id ?? "",
  selectedSection: "main" as WorkoutSection,
  draftItems: [] as WorkoutItem[]
});

const runner = reactive({
  active: false,
  workoutId: "",
  itemIndex: 0,
  setIndex: 0,
  entries: [] as SessionEntry[]
});

const selectedWorkout = computed(() => {
  return (
    state.workouts.find((workout) => workout.id === selectedWorkoutId.value) ??
    state.workouts[0]
  );
});

const quickWorkout = computed(() => {
  return (
    state.workouts.find((workout) => workout.id === quickWorkoutId.value) ??
    state.workouts[0]
  );
});

const workoutOptions = computed<SelectOption[]>(() =>
  state.workouts.map((workout) => ({
    value: workout.id,
    label: workout.name,
    meta: workout.focus
  }))
);

const exerciseOptions = computed<SelectOption[]>(() =>
  state.exercises.map((exercise) => ({
    value: exercise.id,
    label: exercise.name,
    meta: `${exercise.defaultSets} x ${exercise.defaultTarget} ${formatUnit(exercise.unit)}`
  }))
);

const sectionOptions = computed<SelectOption[]>(() =>
  sections.map((section) => ({
    value: section.id,
    label: section.label
  }))
);

const selectedWorkoutSectionGroups = computed(() =>
  selectedWorkout.value ? workoutSectionGroups(selectedWorkout.value.items) : []
);

const draftWorkoutSectionGroups = computed(() =>
  workoutSectionGroups(workoutForm.draftItems)
);

const exerciseModalTitle = computed(() =>
  editingExerciseId.value ? "Edit exercise" : "Exercise"
);

const unitOptions: SelectOption[] = [
  { value: "reps", label: "Reps", meta: "Count each repetition" },
  { value: "seconds", label: "Seconds", meta: "Short timed efforts" },
  { value: "minutes", label: "Minutes", meta: "Long holds or conditioning" }
];

const loadOptions: SelectOption[] = [
  { value: "bodyweight", label: "Bodyweight", meta: "No external load" },
  { value: "weights", label: "Weights", meta: "Track load per set" }
];

const progressMetricOptions: SelectOption[] = [
  {
    value: "score",
    label: "Training score",
    meta: "Volume for reps, time for timed work"
  },
  {
    value: "actual",
    label: "Average reps/time",
    meta: "Average completed target per set"
  },
  { value: "weight", label: "Average weight", meta: "Average load per set" }
];

const activeWorkout = computed(() => {
  return state.workouts.find((workout) => workout.id === runner.workoutId);
});

const activeItem = computed(() => {
  return activeWorkout.value?.items[runner.itemIndex];
});

const activeExercise = computed(() => {
  return activeItem.value
    ? findExercise(activeItem.value.exerciseId)
    : undefined;
});

const activeEntry = computed(() => {
  return activeItem.value
    ? runner.entries.find((entry) => entry.itemId === activeItem.value?.id)
    : undefined;
});

const activeSet = computed(() => {
  return activeEntry.value?.sets[runner.setIndex];
});

const weeklyPlan = computed(() => {
  return days.map((day) => ({
    day,
    workouts: state.workouts.filter((workout) => workout.days.includes(day))
  }));
});

const todayName = computed(
  () => days[(new Date().getDay() + 6) % 7] ?? "Monday"
);

const todaysWorkouts = computed(() =>
  state.workouts.filter((workout) => workout.days.includes(todayName.value))
);

const filteredWorkouts = computed(() => {
  const query = workoutSearch.value.trim().toLowerCase();
  if (!query) return state.workouts;

  return state.workouts.filter((workout) =>
    `${workout.name} ${workout.focus}`.toLowerCase().includes(query)
  );
});

const filteredExercises = computed(() => {
  const query = exerciseSearch.value.trim().toLowerCase();
  if (!query) return state.exercises;

  return state.exercises.filter((exercise) =>
    `${exercise.name} ${exercise.loadType} ${exercise.muscleGroups.join(" ")}`
      .toLowerCase()
      .includes(query)
  );
});

const totalExerciseCount = computed(() => state.exercises.length);
const totalSessions = computed(() => state.sessions.length);
const totalCompletedSets = computed(() =>
  state.sessions.reduce(
    (total, session) =>
      total +
      session.entries.reduce(
        (entryTotal, entry) => entryTotal + entry.sets.length,
        0
      ),
    0
  )
);

const recentSessions = computed(() =>
  [...state.sessions]
    .sort(
      (left, right) =>
        new Date(right.date).getTime() - new Date(left.date).getTime()
    )
    .slice(0, 6)
);

const exerciseProgress = computed(() => {
  return state.exercises.map((exercise) => {
    const entries = state.sessions
      .flatMap((session) =>
        session.entries
          .filter((entry) => entry.exerciseId === exercise.id)
          .map((entry) => ({
            ...entry,
            date: session.date,
            workoutName: session.workoutName
          }))
      )
      .sort(
        (left, right) =>
          new Date(left.date).getTime() - new Date(right.date).getTime()
      );

    const latest = entries.at(-1);
    const previous = entries.at(-2);
    const delta = latest && previous ? latest.score - previous.score : 0;
    const trend: Trend =
      !latest || !previous ? (latest ? "new" : "steady") : getTrend(delta);

    return {
      exercise,
      latest,
      previous,
      delta,
      trend,
      best: entries.reduce((best, entry) => Math.max(best, entry.score), 0),
      sessions: entries.length
    };
  });
});

const selectedProgressExercise = computed(() =>
  findExercise(selectedProgressExerciseId.value)
);

const progressSeries = computed(() => {
  const exercise = selectedProgressExercise.value;
  if (!exercise) return [];

  return state.sessions
    .flatMap((session) =>
      session.entries
        .filter((entry) => entry.exerciseId === exercise.id)
        .map((entry) => {
          const setCount = Math.max(entry.sets.length, 1);
          const actualTotal = entry.sets.reduce(
            (total, set) => total + Number(set.actual || 0),
            0
          );
          const weightTotal = entry.sets.reduce(
            (total, set) => total + Number(set.weight || 0),
            0
          );
          const metricValue =
            progressMetric.value === "actual"
              ? actualTotal / setCount
              : progressMetric.value === "weight"
                ? weightTotal / setCount
                : entry.score;

          return {
            date: session.date,
            label: new Date(session.date).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric"
            }),
            value: Math.round(metricValue * 10) / 10,
            workoutName: session.workoutName
          };
        })
    )
    .sort(
      (left, right) =>
        new Date(left.date).getTime() - new Date(right.date).getTime()
    );
});

const progressChart = computed(() => {
  const values = progressSeries.value.map((point) => point.value);
  if (values.length === 0)
    return {
      coords: [] as string[],
      points: "",
      area: "",
      min: 0,
      max: 0,
      delta: 0
    };

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(max - min, 1);
  const width = 640;
  const height = 220;
  const padX = 24;
  const padY = 24;
  const usableWidth = width - padX * 2;
  const usableHeight = height - padY * 2;
  const lastIndex = Math.max(values.length - 1, 1);

  const coords = values.map((value, index) => {
    const x = padX + (index / lastIndex) * usableWidth;
    const y = padY + (1 - (value - min) / range) * usableHeight;
    return `${Math.round(x)},${Math.round(y)}`;
  });

  return {
    coords,
    points: coords.join(" "),
    area: `${padX},${height - padY} ${coords.join(" ")} ${width - padX},${height - padY}`,
    min,
    max,
    delta: values.at(-1)! - values[0]!
  };
});

watch(
  state,
  async () => {
    if (!settingsLoaded.value) return;

    await persistStateNow();
  },
  { deep: true }
);

watch(
  () => state.workouts.length,
  () => {
    if (
      !state.workouts.some((workout) => workout.id === selectedWorkoutId.value)
    ) {
      selectedWorkoutId.value = state.workouts[0]?.id ?? "";
    }
    if (
      !state.workouts.some((workout) => workout.id === quickWorkoutId.value)
    ) {
      quickWorkoutId.value = state.workouts[0]?.id ?? "";
    }
  }
);

watch(
  () => state.exercises.length,
  () => {
    if (
      !state.exercises.some(
        (exercise) => exercise.id === selectedProgressExerciseId.value
      )
    ) {
      selectedProgressExerciseId.value = state.exercises[0]?.id ?? "";
    }
  }
);

function findExercise(id: string) {
  return state.exercises.find((exercise) => exercise.id === id);
}

function exerciseName(id: string) {
  return findExercise(id)?.name ?? "Deleted exercise";
}

function workoutSectionGroups(items: WorkoutItem[]) {
  return sections.map((section) => ({
    ...section,
    items: items.filter((item) => item.section === section.id)
  }));
}

function formatUnit(unit: UnitType) {
  if (unit === "seconds") return "sec";
  if (unit === "minutes") return "min";
  return "reps";
}

function scoreSet(unit: UnitType, actual: number, weight: number) {
  if (unit === "reps") return actual * Math.max(weight, 1);
  if (unit === "minutes") return actual * 60;
  return actual;
}

function getTrend(delta: number): Trend {
  if (delta > 0.5) return "improved";
  if (delta < -0.5) return "regressed";
  return "steady";
}

function trendCopy(trend: Trend) {
  const labels: Record<Trend, string> = {
    improved: "Improved",
    regressed: "Regressed",
    steady: "Steady",
    new: "New baseline"
  };
  return labels[trend];
}

function formatScore(score: number, unit: UnitType) {
  if (unit === "reps") return `${Math.round(score)} volume`;
  if (unit === "minutes") return `${Math.round(score / 60)} min`;
  return `${Math.round(score)} sec`;
}

function toggleValue(list: string[], value: string) {
  const index = list.indexOf(value);
  if (index >= 0) {
    list.splice(index, 1);
  } else {
    list.push(value);
  }
}

function addCustomMuscle() {
  const value = exerciseForm.customMuscle.trim();
  if (!value) return;

  const existing = state.muscleGroups.find(
    (group) => group.toLowerCase() === value.toLowerCase()
  );
  const muscle = existing ?? value;

  if (!existing) state.muscleGroups.push(muscle);
  if (!exerciseForm.muscleGroups.includes(muscle))
    exerciseForm.muscleGroups.push(muscle);
  exerciseForm.customMuscle = "";
}

function resetExerciseForm() {
  exerciseForm.name = "";
  exerciseForm.muscleGroups = [];
  exerciseForm.customMuscle = "";
  exerciseForm.loadType = "bodyweight";
  exerciseForm.unit = "reps";
  exerciseForm.defaultSets = 3;
  exerciseForm.defaultTarget = 10;
  exerciseForm.defaultWeight = 0;
}

function openCreateExerciseModal() {
  editingExerciseId.value = "";
  resetExerciseForm();
  showCreateExerciseModal.value = true;
}

function openEditExerciseModal(exercise: Exercise) {
  editingExerciseId.value = exercise.id;
  exerciseForm.name = exercise.name;
  exerciseForm.muscleGroups = [...exercise.muscleGroups];
  exerciseForm.customMuscle = "";
  exerciseForm.loadType = exercise.loadType;
  exerciseForm.unit = exercise.unit;
  exerciseForm.defaultSets = exercise.defaultSets;
  exerciseForm.defaultTarget = exercise.defaultTarget;
  exerciseForm.defaultWeight = exercise.defaultWeight;
  showCreateExerciseModal.value = true;
}

function closeExerciseModal() {
  showCreateExerciseModal.value = false;
  editingExerciseId.value = "";
  resetExerciseForm();
}

async function saveExercise() {
  addCustomMuscle();

  if (!exerciseForm.name.trim() || exerciseForm.muscleGroups.length === 0)
    return;

  const exercise: Exercise = {
    id: editingExerciseId.value || makeId("ex"),
    name: exerciseForm.name.trim(),
    muscleGroups: [...exerciseForm.muscleGroups],
    loadType: exerciseForm.loadType,
    unit: exerciseForm.unit,
    defaultSets: Math.max(1, Number(exerciseForm.defaultSets)),
    defaultTarget: Math.max(1, Number(exerciseForm.defaultTarget)),
    defaultWeight:
      exerciseForm.loadType === "weights"
        ? Math.max(0, Number(exerciseForm.defaultWeight))
        : 0
  };

  const existingIndex = state.exercises.findIndex(
    (item) => item.id === editingExerciseId.value
  );
  if (existingIndex >= 0) {
    state.exercises[existingIndex] = exercise;
  } else {
    state.exercises.push(exercise);
    selectedProgressExerciseId.value = exercise.id;
    workoutForm.selectedExerciseId = exercise.id;
  }

  closeExerciseModal();
  await persistStateNow();
}

function addDraftWorkoutItem() {
  const exercise = findExercise(workoutForm.selectedExerciseId);
  if (!exercise) return;

  workoutForm.draftItems.push(
    makeWorkoutItem(exercise, workoutForm.selectedSection)
  );
}

function makeWorkoutItem(
  exercise: Exercise,
  section: WorkoutSection
): WorkoutItem {
  return {
    id: makeId("wi"),
    exerciseId: exercise.id,
    section,
    sets: exercise.defaultSets,
    target: exercise.defaultTarget,
    unit: exercise.unit,
    weight: exercise.defaultWeight
  };
}

async function addExerciseToSelectedWorkout() {
  const workout = selectedWorkout.value;
  const exercise = findExercise(workoutForm.selectedExerciseId);
  if (!workout || !exercise) return;

  workout.items.push(makeWorkoutItem(exercise, workoutForm.selectedSection));
  await persistStateNow();
}

function removeDraftItem(id: string) {
  workoutForm.draftItems = workoutForm.draftItems.filter(
    (item) => item.id !== id
  );
}

async function removeWorkoutItem(workout: Workout, itemId: string) {
  workout.items = workout.items.filter((item) => item.id !== itemId);
  await persistStateNow();
}

async function deleteWorkout(workoutId: string) {
  state.workouts = state.workouts.filter((workout) => workout.id !== workoutId);

  if (runner.workoutId === workoutId) cancelWorkout();

  const fallback = state.workouts[0]?.id ?? "";
  if (selectedWorkoutId.value === workoutId) selectedWorkoutId.value = fallback;
  if (quickWorkoutId.value === workoutId) quickWorkoutId.value = fallback;
  await persistStateNow();
}

async function deleteExercise(exerciseId: string) {
  state.exercises = state.exercises.filter(
    (exercise) => exercise.id !== exerciseId
  );
  state.workouts.forEach((workout) => {
    workout.items = workout.items.filter(
      (item) => item.exerciseId !== exerciseId
    );
  });

  if (runner.entries.some((entry) => entry.exerciseId === exerciseId))
    cancelWorkout();

  if (workoutForm.selectedExerciseId === exerciseId) {
    workoutForm.selectedExerciseId = state.exercises[0]?.id ?? "";
  }
  await persistStateNow();
}

async function createWorkout() {
  if (!workoutForm.name.trim() || workoutForm.draftItems.length === 0) return;

  const workout: Workout = {
    id: makeId("wo"),
    name: workoutForm.name.trim(),
    focus: workoutForm.focus.trim() || "Custom training day",
    days: [...workoutForm.days],
    repeatWeekly: workoutForm.repeatWeekly,
    items: workoutForm.draftItems.map((item) => ({ ...item, id: makeId("wi") }))
  };

  state.workouts.push(workout);
  selectedWorkoutId.value = workout.id;
  quickWorkoutId.value = workout.id;

  workoutForm.name = "";
  workoutForm.focus = "";
  workoutForm.days = [];
  workoutForm.repeatWeekly = true;
  workoutForm.draftItems = [];
  showCreateWorkoutModal.value = false;
  await persistStateNow();
}

async function toggleWorkoutDay(workout: Workout, day: string) {
  toggleValue(workout.days, day);
  await persistStateNow();
}

function startWorkout(workoutId = quickWorkoutId.value) {
  const workout = state.workouts.find((item) => item.id === workoutId);
  if (!workout || workout.items.length === 0) return;

  runner.active = true;
  runner.workoutId = workout.id;
  runner.itemIndex = 0;
  runner.setIndex = 0;
  runner.entries = workout.items.map((item) => ({
    itemId: item.id,
    exerciseId: item.exerciseId,
    section: item.section,
    unit: item.unit,
    score: 0,
    sets: Array.from({ length: item.sets }, () => ({
      target: item.target,
      actual: item.target,
      weight: item.weight
    }))
  }));
}

function nextSet() {
  const item = activeItem.value;
  if (!item) return;

  if (runner.setIndex < item.sets - 1) {
    runner.setIndex += 1;
    return;
  }

  if (runner.itemIndex < (activeWorkout.value?.items.length ?? 0) - 1) {
    runner.itemIndex += 1;
    runner.setIndex = 0;
    return;
  }

  finishWorkout();
}

function previousSet() {
  if (runner.setIndex > 0) {
    runner.setIndex -= 1;
    return;
  }

  if (runner.itemIndex > 0) {
    runner.itemIndex -= 1;
    runner.setIndex = Math.max(
      (activeWorkout.value?.items[runner.itemIndex]?.sets ?? 1) - 1,
      0
    );
  }
}

async function finishWorkout() {
  const workout = activeWorkout.value;
  if (!workout) return;

  const entries = runner.entries.map((entry) => ({
    ...entry,
    score: entry.sets.reduce(
      (total, set) => total + scoreSet(entry.unit, set.actual, set.weight),
      0
    )
  }));

  state.sessions.push({
    id: makeId("session"),
    workoutId: workout.id,
    workoutName: workout.name,
    date: new Date().toISOString(),
    entries
  });

  runner.active = false;
  runner.workoutId = "";
  runner.itemIndex = 0;
  runner.setIndex = 0;
  runner.entries = [];
  await persistStateNow();
}

function cancelWorkout() {
  runner.active = false;
  runner.workoutId = "";
  runner.itemIndex = 0;
  runner.setIndex = 0;
  runner.entries = [];
}

function previousScoreFor(exerciseId: string) {
  const previous = [...state.sessions]
    .reverse()
    .flatMap((session) => session.entries)
    .find((entry) => entry.exerciseId === exerciseId);

  return previous?.score ?? 0;
}

onMounted(async () => {
  if (isNeutralino()) {
    Neutralino.events.on("windowClose", async () => {
      await persistStateNow();
      await Neutralino.app.exit();
    });
  }

  try {
    const loadedState = await loadStateFromSettings();
    Object.assign(state, loadedState);

    selectedWorkoutId.value = state.workouts[0]?.id ?? "";
    quickWorkoutId.value = state.workouts[0]?.id ?? "";
    workoutForm.selectedExerciseId = state.exercises[0]?.id ?? "";
    selectedProgressExerciseId.value = state.exercises[0]?.id ?? "";
  } catch (error) {
    settingsError.value =
      error instanceof Error ? error.message : "Unable to load settings.";
    console.error("Unable to load Nebula settings.", error);
  } finally {
    settingsLoaded.value = true;
    try {
      await saveStateToSettings(state);
    } catch (error) {
      settingsError.value =
        error instanceof Error ? error.message : "Unable to save settings.";
    }
  }
});
</script>

<template>
  <main class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <img class="brand-logo" :src="appLogo" alt="" aria-hidden="true" />
        <strong>W Planner</strong>
      </div>

      <nav class="nav" aria-label="App sections">
        <button
          v-for="tab in ['plan', 'library', 'progress']"
          :key="tab"
          class="nav-button"
          :class="{ active: activeTab === tab }"
          type="button"
          @click="activeTab = tab as 'plan' | 'library' | 'progress'"
        >
          <CalendarDays v-if="tab === 'plan'" :size="17" />
          <Library v-if="tab === 'library'" :size="17" />
          <TrendingUp v-if="tab === 'progress'" :size="17" />
          <span>{{ tab }}</span>
        </button>
      </nav>

      <div class="side-stats">
        <div>
          <span>Exercises</span><strong>{{ totalExerciseCount }}</strong>
        </div>
        <div>
          <span>Sessions</span><strong>{{ totalSessions }}</strong>
        </div>
        <div>
          <span>Sets</span><strong>{{ totalCompletedSets }}</strong>
        </div>
      </div>
    </aside>

    <section class="main-pane">
      <header class="topbar">
        <div>
          <p class="kicker">{{ todayName }}</p>
          <h1>Workout tracker</h1>
          <p v-if="settingsError" class="settings-error">{{ settingsError }}</p>
          <p v-else-if="isSavingSettings" class="settings-note">
            Saving settings...
          </p>
          <p v-else-if="!settingsLoaded" class="settings-note">
            Loading settings file...
          </p>
        </div>
        <div class="start-strip">
          <CustomSelect
            v-model="quickWorkoutId"
            :options="workoutOptions"
            placeholder="Choose workout"
          />
          <button class="button primary" type="button" @click="startWorkout()">
            <Flame :size="16" />
            Start
          </button>
        </div>
      </header>

      <section v-if="activeTab === 'plan'" class="plan-view">
        <div class="subtabs" aria-label="Plan sections">
          <button
            class="subtab"
            :class="{ active: planTab === 'today' }"
            type="button"
            @click="planTab = 'today'"
          >
            <CalendarDays :size="16" />
            Today & planner
          </button>
          <button
            class="subtab"
            :class="{ active: planTab === 'workouts' }"
            type="button"
            @click="planTab = 'workouts'"
          >
            <Dumbbell :size="16" />
            Workouts setup
          </button>
        </div>

        <div v-if="planTab === 'today'" class="plan-stack">
          <section class="panel today-panel">
            <div class="panel-heading">
              <div>
                <p class="kicker">Today</p>
                <h2>Scheduled work</h2>
              </div>
              <Activity :size="18" />
            </div>

            <div v-if="todaysWorkouts.length" class="workout-list">
              <article
                v-for="workout in todaysWorkouts"
                :key="workout.id"
                class="workout-row"
              >
                <div>
                  <strong>{{ workout.name }}</strong>
                  <span
                    >{{ workout.items.length }} exercises ·
                    {{ workout.focus }}</span
                  >
                </div>
                <button
                  class="button compact"
                  type="button"
                  @click="startWorkout(workout.id)"
                >
                  <ArrowRight :size="15" />
                  Run
                </button>
              </article>
            </div>
            <p v-else class="empty">No workout scheduled today.</p>
          </section>

          <section class="panel wide">
            <div class="panel-heading">
              <div>
                <p class="kicker">Planner</p>
                <h2>Weekly board</h2>
              </div>
            </div>

            <div class="week-grid">
              <article
                v-for="day in weeklyPlan"
                :key="day.day"
                class="day-card"
              >
                <h3>{{ day.day }}</h3>
                <button
                  v-for="workout in day.workouts"
                  :key="workout.id"
                  class="workout-pill"
                  type="button"
                  @click="startWorkout(workout.id)"
                >
                  <Dumbbell :size="14" />
                  <span>{{ workout.name }}</span>
                </button>
                <span v-if="!day.workouts.length" class="empty small"
                  >Rest</span
                >
              </article>
            </div>
          </section>
        </div>

        <div v-if="planTab === 'workouts'" class="setup-stack">
          <section class="panel schedule-panel">
            <div class="panel-heading">
              <div>
                <p class="kicker">Schedule</p>
                <h2>Workout days</h2>
              </div>
              <CustomSelect
                v-model="selectedWorkoutId"
                :options="workoutOptions"
                placeholder="Workout"
              />
            </div>

            <div v-if="selectedWorkout" class="day-toggle-grid">
              <button
                v-for="day in days"
                :key="day"
                class="day-toggle"
                :class="{ selected: selectedWorkout.days.includes(day) }"
                type="button"
                @click="toggleWorkoutDay(selectedWorkout, day)"
              >
                <strong>{{ day.slice(0, 3) }}</strong>
                <span>{{
                  selectedWorkout.days.includes(day) ? "On" : "Off"
                }}</span>
              </button>
            </div>
          </section>

          <section class="panel workouts-list-panel">
            <div class="panel-heading">
              <div>
                <p class="kicker">Workouts</p>
                <h2>Manage library</h2>
              </div>
              <button
                class="button compact primary"
                type="button"
                @click="showCreateWorkoutModal = true"
              >
                <Plus :size="15" />
                Add workout
              </button>
            </div>

            <input v-model="workoutSearch" placeholder="Search workouts" />

            <div v-if="filteredWorkouts.length" class="workout-card-grid">
              <button
                v-for="workout in filteredWorkouts"
                :key="workout.id"
                class="workout-select-card"
                :class="{ selected: selectedWorkoutId === workout.id }"
                type="button"
                @click="selectedWorkoutId = workout.id"
              >
                <strong>{{ workout.name }}</strong>
                <span
                  >{{ workout.items.length }} exercises ·
                  {{ workout.focus }}</span
                >
              </button>
            </div>
            <p v-else class="empty">No workouts match that search.</p>
          </section>

          <section v-if="selectedWorkout" class="panel workout-manager">
            <div class="panel-heading">
              <div>
                <p class="kicker">Manage</p>
                <h2>{{ selectedWorkout.name }}</h2>
              </div>
              <button
                class="button compact danger-action"
                type="button"
                @click="deleteWorkout(selectedWorkout.id)"
              >
                <Trash2 :size="15" />
                Delete workout
              </button>
            </div>

            <p class="manager-help">
              Add exercises to this workout, then adjust sets, targets, and
              weight.
            </p>

            <div class="add-row">
              <CustomSelect
                v-model="workoutForm.selectedExerciseId"
                :options="exerciseOptions"
                placeholder="Exercise"
              />
              <CustomSelect
                v-model="workoutForm.selectedSection"
                :options="sectionOptions"
                placeholder="Section"
              />
              <button
                class="button compact"
                type="button"
                @click="addExerciseToSelectedWorkout"
              >
                <Plus :size="15" />
                Add
              </button>
            </div>

            <div
              v-if="selectedWorkout.items.length"
              class="workout-section-stack"
            >
              <section
                v-for="group in selectedWorkoutSectionGroups"
                :key="group.id"
                class="workout-section"
                :class="`section-${group.id}`"
              >
                <div class="section-heading">
                  <span>{{ group.label }}</span>
                  <small
                    >{{ group.items.length }}
                    {{
                      group.items.length === 1 ? "exercise" : "exercises"
                    }}</small
                  >
                </div>
                <div v-if="group.items.length" class="draft-list">
                  <article
                    v-for="item in group.items"
                    :key="item.id"
                    class="draft-item"
                  >
                    <div>
                      <strong>{{ exerciseName(item.exerciseId) }}</strong>
                      <span
                        >{{ item.sets }} x {{ item.target }}
                        {{ formatUnit(item.unit) }}</span
                      >
                    </div>
                    <div class="mini-inputs">
                      <input
                        v-model.number="item.sets"
                        type="number"
                        min="1"
                        aria-label="sets"
                      />
                      <input
                        v-model.number="item.target"
                        type="number"
                        min="1"
                        aria-label="target"
                      />
                      <input
                        v-model.number="item.weight"
                        type="number"
                        min="0"
                        aria-label="weight"
                      />
                    </div>
                    <button
                      class="icon-button"
                      type="button"
                      aria-label="Remove exercise from workout"
                      @click="removeWorkoutItem(selectedWorkout, item.id)"
                    >
                      <X :size="15" />
                    </button>
                  </article>
                </div>
                <p v-else class="empty small">No exercises in this section.</p>
              </section>
            </div>
            <p v-else class="empty">This workout has no exercises yet.</p>
          </section>
        </div>
      </section>

      <section v-if="activeTab === 'library'" class="library-view">
        <section class="panel wide">
          <div class="panel-heading">
            <div>
              <p class="kicker">Library</p>
              <h2>Exercises</h2>
            </div>
            <button
              class="button compact primary"
              type="button"
              @click="openCreateExerciseModal"
            >
              <Plus :size="15" />
              Add exercise
            </button>
          </div>

          <input
            v-model="exerciseSearch"
            placeholder="Search exercises, muscles, or load type"
          />

          <div class="exercise-grid">
            <article
              v-for="exercise in filteredExercises"
              :key="exercise.id"
              class="exercise-card"
            >
              <div class="exercise-top">
                <h3>{{ exercise.name }}</h3>
                <div class="card-actions">
                  <span class="badge">{{ exercise.loadType }}</span>
                  <button
                    class="icon-button"
                    type="button"
                    aria-label="Edit exercise"
                    @click="openEditExerciseModal(exercise)"
                  >
                    <Pencil :size="14" />
                  </button>
                  <button
                    class="icon-button danger"
                    type="button"
                    aria-label="Delete exercise"
                    @click="deleteExercise(exercise.id)"
                  >
                    <Trash2 :size="14" />
                  </button>
                </div>
              </div>
              <p>
                {{ exercise.defaultSets }} x {{ exercise.defaultTarget }}
                {{ formatUnit(exercise.unit) }}
              </p>
              <div class="chip-row">
                <span v-for="group in exercise.muscleGroups" :key="group">{{
                  group
                }}</span>
              </div>
            </article>
          </div>
          <p v-if="!filteredExercises.length" class="empty">
            No exercises match that search.
          </p>
        </section>
      </section>

      <section v-if="activeTab === 'progress'" class="progress-dashboard">
        <section class="panel progress-chart-panel">
          <div class="panel-heading">
            <div>
              <p class="kicker">Progress</p>
              <h2>Improvement chart</h2>
            </div>
            <div class="chart-controls">
              <CustomSelect
                v-model="selectedProgressExerciseId"
                :options="exerciseOptions"
                placeholder="Exercise"
              />
              <CustomSelect
                v-model="progressMetric"
                :options="progressMetricOptions"
                placeholder="Metric"
              />
            </div>
          </div>

          <div class="chart-summary">
            <div>
              <span>Exercise</span>
              <strong>{{
                selectedProgressExercise?.name ?? "No exercise"
              }}</strong>
            </div>
            <div>
              <span>Sessions</span>
              <strong>{{ progressSeries.length }}</strong>
            </div>
            <div>
              <span>Change</span>
              <strong
                :class="{
                  positive: progressChart.delta > 0,
                  negative: progressChart.delta < 0
                }"
              >
                {{ progressChart.delta > 0 ? "+" : ""
                }}{{ Math.round(progressChart.delta * 10) / 10 }}
              </strong>
            </div>
          </div>

          <div v-if="progressSeries.length > 1" class="chart-wrap">
            <svg
              viewBox="0 0 640 220"
              role="img"
              aria-label="Exercise progress chart"
            >
              <line x1="24" y1="196" x2="616" y2="196" />
              <line x1="24" y1="24" x2="24" y2="196" />
              <polygon :points="progressChart.area" />
              <polyline :points="progressChart.points" />
              <circle
                v-for="point in progressSeries"
                :key="point.date"
                :cx="
                  progressChart.coords[progressSeries.indexOf(point)]?.split(
                    ','
                  )[0]
                "
                :cy="
                  progressChart.coords[progressSeries.indexOf(point)]?.split(
                    ','
                  )[1]
                "
                r="4"
              />
            </svg>
            <div class="chart-axis">
              <span>{{ progressSeries[0]?.label }}</span>
              <span>{{ progressSeries.at(-1)?.label }}</span>
            </div>
          </div>
          <p v-else class="empty">
            Complete this exercise in at least two sessions to draw a trend
            line.
          </p>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <p class="kicker">Signals</p>
              <h2>Exercise trends</h2>
            </div>
          </div>
          <div class="progress-list">
            <article
              v-for="item in exerciseProgress"
              :key="item.exercise.id"
              class="progress-row"
            >
              <div>
                <strong>{{ item.exercise.name }}</strong
                ><span>{{ item.sessions }} logged sessions</span>
              </div>
              <div class="trend" :class="item.trend">
                {{ trendCopy(item.trend) }}
                <small v-if="item.latest"
                  >Best {{ formatScore(item.best, item.latest.unit) }}</small
                >
              </div>
            </article>
          </div>
        </section>

        <section class="panel">
          <div class="panel-heading">
            <div>
              <p class="kicker">History</p>
              <h2>Sessions</h2>
            </div>
          </div>
          <div v-if="recentSessions.length" class="session-list">
            <article
              v-for="session in recentSessions"
              :key="session.id"
              class="session-card"
            >
              <strong>{{ session.workoutName }}</strong>
              <span>{{ new Date(session.date).toLocaleString() }}</span>
              <small>{{ session.entries.length }} exercises</small>
            </article>
          </div>
          <p v-else class="empty">No completed sessions yet.</p>
        </section>
      </section>
    </section>

    <section
      v-if="showCreateWorkoutModal"
      class="modal-backdrop"
      @click.self="showCreateWorkoutModal = false"
    >
      <form class="modal-card" @submit.prevent="createWorkout">
        <div class="runner-top">
          <div>
            <p class="kicker">Create</p>
            <h2>Workout</h2>
          </div>
          <button
            class="icon-button"
            type="button"
            aria-label="Close create workout"
            @click="showCreateWorkoutModal = false"
          >
            <X :size="16" />
          </button>
        </div>

        <label
          >Workout name<input
            v-model="workoutForm.name"
            placeholder="Upper body strength"
        /></label>
        <label
          >Focus<input v-model="workoutForm.focus" placeholder="Press and pull"
        /></label>

        <div class="segmented">
          <button
            class="segment"
            :class="{ active: workoutForm.repeatWeekly }"
            type="button"
            @click="workoutForm.repeatWeekly = true"
          >
            <Repeat2 :size="15" /> Repeat
          </button>
          <button
            class="segment"
            :class="{ active: !workoutForm.repeatWeekly }"
            type="button"
            @click="workoutForm.repeatWeekly = false"
          >
            <Sparkles :size="15" /> Custom
          </button>
        </div>

        <div class="weekday-toggle-grid">
          <button
            v-for="day in days"
            :key="day"
            class="weekday-toggle"
            :class="{ selected: workoutForm.days.includes(day) }"
            type="button"
            @click="toggleValue(workoutForm.days, day)"
          >
            {{ day.slice(0, 3) }}
          </button>
        </div>

        <div class="add-row">
          <CustomSelect
            v-model="workoutForm.selectedExerciseId"
            :options="exerciseOptions"
            placeholder="Exercise"
          />
          <CustomSelect
            v-model="workoutForm.selectedSection"
            :options="sectionOptions"
            placeholder="Section"
          />
          <button
            class="button compact"
            type="button"
            @click="addDraftWorkoutItem"
          >
            <Plus :size="15" />Add
          </button>
        </div>

        <div v-if="workoutForm.draftItems.length" class="workout-section-stack">
          <section
            v-for="group in draftWorkoutSectionGroups"
            :key="group.id"
            class="workout-section"
            :class="`section-${group.id}`"
          >
            <div class="section-heading">
              <span>{{ group.label }}</span>
              <small
                >{{ group.items.length }}
                {{ group.items.length === 1 ? "exercise" : "exercises" }}</small
              >
            </div>
            <div v-if="group.items.length" class="draft-list">
              <article
                v-for="item in group.items"
                :key="item.id"
                class="draft-item"
              >
                <div>
                  <strong>{{ exerciseName(item.exerciseId) }}</strong
                  ><span
                    >{{ item.sets }} x {{ item.target }}
                    {{ formatUnit(item.unit) }}</span
                  >
                </div>
                <div class="mini-inputs">
                  <input
                    v-model.number="item.sets"
                    type="number"
                    min="1"
                    aria-label="sets"
                  />
                  <input
                    v-model.number="item.target"
                    type="number"
                    min="1"
                    aria-label="target"
                  />
                  <input
                    v-model.number="item.weight"
                    type="number"
                    min="0"
                    aria-label="weight"
                  />
                </div>
                <button
                  class="icon-button"
                  type="button"
                  aria-label="Remove"
                  @click="removeDraftItem(item.id)"
                >
                  <X :size="15" />
                </button>
              </article>
            </div>
            <p v-else class="empty small">No exercises in this section.</p>
          </section>
        </div>

        <button class="button primary full" type="submit">
          <Save :size="16" />Save workout
        </button>
      </form>
    </section>

    <section
      v-if="showCreateExerciseModal"
      class="modal-backdrop"
      @click.self="closeExerciseModal"
    >
      <form class="modal-card" @submit.prevent="saveExercise">
        <div class="runner-top">
          <div>
            <p class="kicker">{{ editingExerciseId ? "Edit" : "Create" }}</p>
            <h2>{{ exerciseModalTitle }}</h2>
          </div>
          <button
            class="icon-button"
            type="button"
            aria-label="Close exercise form"
            @click="closeExerciseModal"
          >
            <X :size="16" />
          </button>
        </div>

        <label
          >Exercise name<input
            v-model="exerciseForm.name"
            placeholder="Bulgarian split squat"
        /></label>

        <div>
          <span class="field-label">Muscle groups</span>
          <div class="chip-grid">
            <button
              v-for="group in state.muscleGroups"
              :key="group"
              class="chip"
              :class="{ selected: exerciseForm.muscleGroups.includes(group) }"
              type="button"
              @click="toggleValue(exerciseForm.muscleGroups, group)"
            >
              {{ group }}
            </button>
          </div>
        </div>

        <div class="inline-control">
          <input
            v-model="exerciseForm.customMuscle"
            placeholder="Add muscle group"
          />
          <button class="button compact" type="button" @click="addCustomMuscle">
            <Plus :size="15" />Add
          </button>
        </div>

        <div class="form-grid">
          <CustomSelect
            v-model="exerciseForm.unit"
            :options="unitOptions"
            label="Tracking"
          />
          <CustomSelect
            v-model="exerciseForm.loadType"
            :options="loadOptions"
            label="Load"
          />
        </div>

        <div class="form-grid three">
          <label
            >Sets<input
              v-model.number="exerciseForm.defaultSets"
              type="number"
              min="1"
          /></label>
          <label
            >Target<input
              v-model.number="exerciseForm.defaultTarget"
              type="number"
              min="1"
          /></label>
          <label
            >Weight<input
              v-model.number="exerciseForm.defaultWeight"
              type="number"
              min="0"
              :disabled="exerciseForm.loadType === 'bodyweight'"
          /></label>
        </div>

        <button class="button primary full" type="submit">
          <Save :size="16" />Save exercise
        </button>
      </form>
    </section>

    <section
      v-if="
        runner.active &&
        activeWorkout &&
        activeItem &&
        activeExercise &&
        activeSet
      "
      class="runner"
    >
      <div class="runner-card">
        <div class="runner-top">
          <div>
            <p class="kicker">{{ sectionLabels[activeItem.section] }}</p>
            <h2>{{ activeExercise.name }}</h2>
            <span
              >Set {{ runner.setIndex + 1 }} of {{ activeItem.sets }} ·
              {{ activeWorkout.name }}</span
            >
          </div>
          <button
            class="icon-button"
            type="button"
            aria-label="Close runner"
            @click="cancelWorkout"
          >
            <X :size="16" />
          </button>
        </div>

        <div class="set-card">
          <p>Target {{ activeSet.target }} {{ formatUnit(activeItem.unit) }}</p>
          <div class="form-grid">
            <label
              >Completed {{ formatUnit(activeItem.unit)
              }}<input v-model.number="activeSet.actual" type="number" min="0"
            /></label>
            <label
              >Weight<input
                v-model.number="activeSet.weight"
                type="number"
                min="0"
            /></label>
          </div>
          <p class="empty small">
            Previous score:
            {{
              formatScore(previousScoreFor(activeExercise.id), activeItem.unit)
            }}
          </p>
        </div>

        <div class="runner-actions">
          <button class="button" type="button" @click="previousSet">
            <ChevronLeft :size="16" />Back
          </button>
          <button class="button primary" type="button" @click="nextSet">
            <ArrowRight :size="16" />
            {{
              runner.itemIndex === activeWorkout.items.length - 1 &&
              runner.setIndex === activeItem.sets - 1
                ? "Finish"
                : "Next set"
            }}
          </button>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
:global(*) {
  box-sizing: border-box;
}

:global(body) {
  margin: 0;
  min-width: 320px;
  color: #2d2b36;
  background:
    radial-gradient(
      circle at top left,
      rgba(173, 216, 199, 0.5),
      transparent 34rem
    ),
    linear-gradient(135deg, #fff9f3 0%, #f6fbf7 48%, #f9f2ff 100%);
  font-family:
    Inter,
    ui-sans-serif,
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    "Segoe UI",
    sans-serif;
}

button,
input,
select {
  font: inherit;
}

button {
  cursor: pointer;
}

input,
select {
  width: 100%;
  border: 1px solid rgba(94, 87, 113, 0.18);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.78);
  color: #2d2b36;
  min-height: 2.55rem;
  padding: 0.65rem 0.75rem;
  outline: none;
  transition:
    border-color 160ms ease,
    box-shadow 160ms ease,
    background 160ms ease;
}

input:focus,
select:focus {
  border-color: #9ab9aa;
  box-shadow: 0 0 0 3px rgba(154, 185, 170, 0.22);
  background: #fff;
}

input:disabled {
  opacity: 0.5;
}

label,
.field-label {
  display: grid;
  gap: 0.45rem;
  color: #625d6d;
  font-size: 0.86rem;
  font-weight: 650;
}

.min-h-screen {
  min-height: 100vh;
}

.shell {
  width: min(1440px, calc(100% - 2rem));
  margin: 0 auto;
  padding: 2rem 0 4rem;
}

.hero,
.panel,
.stat-card,
.runner-card {
  border: 1px solid rgba(94, 87, 113, 0.14);
  box-shadow: 0 24px 80px rgba(71, 63, 84, 0.1);
  backdrop-filter: blur(18px);
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(20rem, 28rem);
  gap: 2rem;
  align-items: end;
  padding: clamp(1.4rem, 3vw, 2.5rem);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.56);
}

.eyebrow {
  margin: 0 0 0.55rem;
  color: #7c6f91;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}

h1,
h2,
h3,
p {
  margin-top: 0;
}

h1 {
  max-width: 48rem;
  margin-bottom: 1rem;
  font-size: clamp(2.3rem, 5vw, 5.4rem);
  line-height: 0.97;
  letter-spacing: 0;
}

h2 {
  margin-bottom: 0;
  font-size: 1.25rem;
}

h3 {
  margin-bottom: 0.55rem;
  font-size: 1rem;
}

.hero-copy {
  max-width: 48rem;
  margin-bottom: 0;
  color: #625d6d;
  font-size: 1.02rem;
  line-height: 1.7;
}

.quick-start {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid rgba(94, 87, 113, 0.12);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.55);
}

.inline-control,
.add-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.65rem;
  align-items: center;
}

.add-row {
  grid-template-columns: minmax(0, 1fr) minmax(8.5rem, 11rem) auto;
}

.button,
.icon-button,
.tab,
.chip,
.day-toggle,
.workout-pill,
.segment {
  border: 1px solid transparent;
  border-radius: 8px;
  min-height: 2.55rem;
  transition:
    transform 160ms ease,
    border-color 160ms ease,
    background 160ms ease,
    box-shadow 160ms ease;
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.7rem 1rem;
  font-weight: 800;
}

.button:hover,
.icon-button:hover,
.tab:hover,
.chip:hover,
.day-toggle:hover,
.workout-pill:hover,
.segment:hover {
  transform: translateY(-1px);
}

.primary {
  background: #8fbba6;
  color: #10251c;
  box-shadow: 0 12px 30px rgba(143, 187, 166, 0.35);
}

.ghost {
  border-color: rgba(94, 87, 113, 0.16);
  background: rgba(255, 255, 255, 0.7);
  color: #4a4655;
}

.full {
  width: 100%;
}

.muted {
  margin: 0;
  color: #756f80;
  font-size: 0.88rem;
  line-height: 1.5;
}

.tabs {
  display: inline-grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.3rem;
  margin: 1rem 0;
  padding: 0.35rem;
  border: 1px solid rgba(94, 87, 113, 0.12);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.58);
}

.tab {
  background: transparent;
  color: #625d6d;
  padding: 0.55rem 1rem;
  text-transform: capitalize;
  font-weight: 800;
}

.tab.active,
.segment.active {
  border-color: rgba(94, 87, 113, 0.14);
  background: #fff;
  color: #302c39;
  box-shadow: 0 8px 24px rgba(71, 63, 84, 0.08);
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
}

.stat-card {
  display: grid;
  gap: 0.55rem;
  min-height: 7rem;
  padding: 1rem;
  border-radius: 8px;
}

.stat-card span {
  color: #625d6d;
  font-weight: 750;
}

.stat-card strong {
  font-size: 2rem;
}

.mint {
  background: rgba(207, 236, 220, 0.72);
}

.peach {
  background: rgba(255, 221, 205, 0.72);
}

.lilac {
  background: rgba(226, 216, 247, 0.72);
}

.workspace {
  display: grid;
  grid-template-columns: minmax(20rem, 0.85fr) minmax(0, 1.4fr);
  gap: 1rem;
  align-items: start;
}

.workspace > .wide:first-child {
  grid-column: span 1;
}

.panel {
  display: grid;
  gap: 1rem;
  padding: 1rem;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.66);
}

.panel.wide {
  min-width: 0;
}

.panel-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
}

.day-toggle-grid,
.week-grid,
.exercise-grid,
.chip-grid {
  display: grid;
  gap: 0.75rem;
}

.day-toggle-grid {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.day-toggle {
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.54);
  color: #625d6d;
  text-align: left;
}

.day-toggle span {
  font-weight: 850;
  color: #2d2b36;
}

.day-toggle small {
  min-height: 2.3em;
  color: #756f80;
}

.day-toggle.selected {
  border-color: rgba(143, 187, 166, 0.75);
  background: rgba(207, 236, 220, 0.8);
}

.week-grid {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.day-card,
.exercise-card,
.session-card,
.progress-row,
.draft-item,
.set-card {
  border: 1px solid rgba(94, 87, 113, 0.12);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.56);
}

.day-card {
  min-height: 11rem;
  padding: 0.85rem;
}

.stack,
.session-list,
.progress-list,
.draft-list {
  display: grid;
  gap: 0.7rem;
}

.workout-pill {
  width: 100%;
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem;
  background: rgba(255, 221, 205, 0.68);
  text-align: left;
}

.workout-pill span,
.draft-item span,
.progress-row span,
.session-card span,
.session-card small {
  color: #756f80;
  font-size: 0.8rem;
}

.segmented {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.35rem;
  padding: 0.35rem;
  border-radius: 8px;
  background: rgba(94, 87, 113, 0.07);
}

.segment {
  background: transparent;
  color: #625d6d;
  font-weight: 800;
}

.checkbox-grid,
.form-grid {
  display: grid;
  gap: 0.65rem;
}

.checkbox-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.weekday-toggle-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.45rem;
}

.weekday-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2.55rem;
  border: 1px solid #c9c7bd;
  border-radius: 7px;
  background: #fbfaf6;
  color: #242420;
  font-weight: 780;
}

.weekday-toggle:hover {
  border-color: #77746c;
  background: #ece9e1;
  color: #151512;
}

.weekday-toggle.selected {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.form-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.check {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.6rem;
  border: 1px solid rgba(94, 87, 113, 0.12);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.5);
}

.check input {
  width: 1rem;
  min-height: 1rem;
  accent-color: #8fbba6;
}

.draft-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 0.7rem;
  align-items: center;
  padding: 0.65rem;
}

.mini-inputs {
  display: grid;
  grid-template-columns: repeat(3, 4.5rem);
  gap: 0.4rem;
}

.icon-button {
  width: 2.25rem;
  min-height: 2.25rem;
  background: rgba(255, 255, 255, 0.7);
  color: #625d6d;
  font-weight: 900;
}

.chip-grid {
  grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr));
}

.chip {
  padding: 0.58rem 0.7rem;
  background: rgba(255, 255, 255, 0.58);
  color: #625d6d;
  font-weight: 750;
}

.chip.selected {
  border-color: rgba(226, 216, 247, 0.95);
  background: rgba(226, 216, 247, 0.75);
  color: #31283d;
}

.exercise-grid {
  grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
}

.exercise-card {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
}

.exercise-top {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 0.75rem;
}

.badge {
  border-radius: 999px;
  background: rgba(207, 236, 220, 0.8);
  padding: 0.25rem 0.6rem;
  color: #355646;
  font-size: 0.75rem;
  font-weight: 850;
  white-space: nowrap;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.chip-row span {
  border-radius: 999px;
  background: rgba(255, 221, 205, 0.68);
  padding: 0.25rem 0.55rem;
  color: #6b5046;
  font-size: 0.76rem;
  font-weight: 800;
}

.progress-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1rem;
  align-items: center;
  padding: 0.85rem;
}

.progress-row > div:first-child,
.session-card {
  display: grid;
  gap: 0.25rem;
}

.trend {
  display: grid;
  gap: 0.15rem;
  min-width: 8rem;
  border-radius: 8px;
  padding: 0.55rem 0.75rem;
  text-align: right;
  font-weight: 900;
}

.trend small {
  color: inherit;
  opacity: 0.78;
  font-size: 0.72rem;
}

.trend.improved {
  background: rgba(207, 236, 220, 0.9);
  color: #28513f;
}

.trend.regressed {
  background: rgba(255, 221, 205, 0.9);
  color: #724333;
}

.trend.steady,
.trend.new {
  background: rgba(226, 216, 247, 0.8);
  color: #49385e;
}

.session-card {
  padding: 0.85rem;
}

.runner {
  position: fixed;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgba(45, 43, 54, 0.36);
}

.runner-card {
  width: min(38rem, 100%);
  display: grid;
  gap: 1rem;
  border-radius: 8px;
  background: #fff9f3;
  padding: 1rem;
}

.runner-top {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.runner-top span {
  color: #756f80;
}

.set-card {
  display: grid;
  gap: 0.85rem;
  padding: 1rem;
  background: rgba(246, 251, 247, 0.9);
}

.runner-actions {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

@media (max-width: 1100px) {
  .hero,
  .workspace {
    grid-template-columns: 1fr;
  }

  .week-grid,
  .day-toggle-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 760px) {
  .shell {
    width: min(100% - 1rem, 1440px);
    padding-top: 0.5rem;
  }

  .hero {
    padding: 1rem;
  }

  .stats-grid,
  .form-grid,
  .checkbox-grid,
  .add-row,
  .inline-control,
  .progress-row,
  .draft-item {
    grid-template-columns: 1fr;
  }

  .week-grid,
  .day-toggle-grid {
    grid-template-columns: 1fr;
  }

  .tabs {
    width: 100%;
  }

  .mini-inputs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .panel-heading {
    display: grid;
  }
}

/* Professional monochrome pass */
:global(body) {
  color: #e9e6dd;
  background:
    linear-gradient(180deg, rgba(235, 232, 222, 0.03), transparent 22rem),
    #0d0d0c;
}

input {
  border-color: #30302d;
  background: #151515;
  color: #e9e6dd;
}

input::placeholder {
  color: #77756f;
}

input:focus {
  border-color: #d9d5ca;
  box-shadow: 0 0 0 3px rgba(217, 213, 202, 0.11);
  background: #191918;
}

label,
.field-label {
  color: #a8a59d;
}

.hero,
.panel,
.stat-card,
.runner-card {
  border-color: #2b2b28;
  box-shadow: none;
  backdrop-filter: none;
}

.hero {
  align-items: stretch;
  background: #111110;
}

.hero > div:first-child {
  display: grid;
  align-content: end;
  min-height: 22rem;
}

.eyebrow {
  color: #a8a59d;
}

h1,
h2,
h3 {
  color: #f0ede5;
}

h1 {
  max-width: 56rem;
  font-size: clamp(2.6rem, 6vw, 6.25rem);
  font-weight: 820;
}

.hero-copy,
.muted,
.workout-pill span,
.draft-item span,
.progress-row span,
.session-card span,
.session-card small {
  color: #a8a59d;
}

.quick-start {
  align-self: end;
  border-color: #2b2b28;
  background: #171716;
}

.quick-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: #f0ede5;
  font-size: 0.92rem;
  font-weight: 780;
}

.tabs {
  border-color: #2b2b28;
  background: #111110;
}

.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  color: #a8a59d;
}

.tab.active,
.segment.active {
  border-color: #393935;
  background: #e3dfd3;
  color: #121211;
  box-shadow: none;
}

.stat-card {
  position: relative;
  min-height: 8rem;
  overflow: hidden;
  background: #141413;
}

.stat-card::after {
  position: absolute;
  right: 1rem;
  bottom: 0.8rem;
  width: 42%;
  height: 1px;
  background: #e3dfd3;
  content: "";
  opacity: 0.35;
}

.stat-card svg {
  color: #e3dfd3;
}

.stat-card span {
  color: #a8a59d;
}

.stat-card strong {
  color: #f0ede5;
  font-weight: 780;
}

.panel {
  background: #111110;
}

.primary {
  border-color: #e3dfd3;
  background: #e3dfd3;
  color: #10100f;
  box-shadow: none;
}

.ghost {
  border-color: #363632;
  background: #171716;
  color: #e9e6dd;
}

.button {
  gap: 0.45rem;
}

.button:hover,
.icon-button:hover,
.tab:hover,
.chip:hover,
.day-toggle:hover,
.workout-pill:hover,
.segment:hover {
  transform: none;
  border-color: #e3dfd3;
}

.day-toggle,
.day-card,
.exercise-card,
.session-card,
.progress-row,
.draft-item,
.set-card {
  border-color: #2b2b28;
  background: #161615;
}

.day-toggle {
  color: #a8a59d;
}

.day-toggle span,
.exercise-card p {
  color: #e9e6dd;
}

.day-toggle small {
  color: #8f8c85;
}

.day-toggle.selected {
  border-color: #e3dfd3;
  background: #22221f;
}

.workout-pill {
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  border-color: #31312e;
  background: #1b1b19;
  color: #e9e6dd;
}

.workout-pill span {
  grid-column: 2;
}

.segmented {
  background: #181817;
}

.segment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  color: #a8a59d;
}

.check {
  border-color: #2b2b28;
  background: #161615;
  color: #c9c5bb;
}

.check input {
  accent-color: #e3dfd3;
}

.chip {
  border-color: #30302d;
  background: #151515;
  color: #c9c5bb;
}

.chip.selected {
  border-color: #e3dfd3;
  background: #e3dfd3;
  color: #10100f;
}

.badge,
.chip-row span {
  background: #252522;
  color: #d8d4c9;
}

.trend {
  border: 1px solid #30302d;
}

.trend.improved,
.trend.regressed,
.trend.steady,
.trend.new {
  background: #1b1b19;
  color: #e9e6dd;
}

.trend.improved {
  border-color: #d9d5ca;
}

.trend.regressed {
  border-color: #746e63;
}

.runner {
  background: rgba(0, 0, 0, 0.68);
}

.runner-card {
  background: #111110;
}

.runner-top span {
  color: #a8a59d;
}

.set-card {
  background: #161615;
}

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-color: #30302d;
  background: #181817;
  color: #e9e6dd;
}

.mini-inputs input {
  min-height: 2.3rem;
}

/* App workbench layout */
:global(body) {
  overflow-x: hidden;
  color: #e8e5dc;
  background: #0d0d0c;
}

.app-shell {
  display: grid;
  grid-template-columns: 14.5rem minmax(0, 1fr);
  min-height: 100vh;
}

.sidebar {
  position: sticky;
  top: 0;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 1rem;
  height: 100vh;
  border-right: 1px solid #2a2a27;
  background: #10100f;
  padding: 1rem;
}

.brand,
.quick-title {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  color: #f0ede6;
}

.brand {
  min-height: 2.75rem;
  font-size: 1rem;
}

.brand-logo {
  display: block;
  width: 1.55rem;
  height: auto;
  flex: 0 0 auto;
}

.nav {
  display: grid;
  align-content: start;
  gap: 0.35rem;
}

.nav-button {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  min-height: 2.65rem;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: #aaa79f;
  padding: 0.65rem 0.75rem;
  text-align: left;
  text-transform: capitalize;
}

.nav-button.active,
.nav-button:hover {
  border-color: #3a3a36;
  background: #1b1b19;
  color: #f0ede6;
}

.side-stats {
  display: grid;
  gap: 0.5rem;
}

.side-stats div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #282825;
  border-radius: 7px;
  background: #151514;
  padding: 0.65rem 0.7rem;
}

.side-stats span,
.kicker,
.empty,
.workout-row span,
.draft-item span,
.progress-row span,
.session-card span,
.session-card small {
  color: #9f9c94;
  font-size: 0.78rem;
}

.side-stats strong {
  color: #ede9df;
}

.main-pane {
  min-width: 0;
  padding: 1rem;
}

.topbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(22rem, 34rem);
  gap: 1rem;
  align-items: end;
  margin-bottom: 1rem;
  border: 1px solid #2a2a27;
  border-radius: 8px;
  background: #111110;
  padding: 0.9rem 1rem;
}

.kicker {
  margin: 0 0 0.3rem;
  font-weight: 780;
  letter-spacing: 0;
  text-transform: uppercase;
}

h1,
h2,
h3,
p {
  margin-top: 0;
}

h1 {
  margin-bottom: 0;
  color: #f1eee6;
  font-size: 1.55rem;
  line-height: 1.15;
}

h2 {
  margin-bottom: 0;
  color: #f1eee6;
  font-size: 1rem;
}

h3 {
  margin-bottom: 0.55rem;
  color: #f1eee6;
  font-size: 0.9rem;
}

.start-strip,
.inline-control,
.add-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.55rem;
  align-items: end;
}

.start-strip :deep(.select-trigger),
.start-strip .button {
  height: 3.5rem;
  min-height: 3.5rem;
}

.add-row {
  grid-template-columns: minmax(0, 1fr) minmax(9rem, 12rem) auto;
}

.add-row :deep(.select-trigger),
.add-row .button {
  height: 2.75rem;
  min-height: 2.75rem;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: minmax(22rem, 0.85fr) minmax(0, 1.35fr);
  gap: 1rem;
  align-items: start;
}

.plan-view {
  display: grid;
  gap: 1rem;
}

.plan-stack,
.setup-stack,
.library-view {
  display: grid;
  gap: 1rem;
}

.plan-stack .panel,
.setup-stack .panel,
.library-view .panel {
  width: 100%;
}

.subtabs {
  display: inline-grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.35rem;
  width: min(100%, 32rem);
  border: 1px solid #d7d4ca;
  border-radius: 8px;
  background: #efede6;
  padding: 0.3rem;
}

.subtab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 2.45rem;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: #55554f;
  font-weight: 760;
}

.subtab.active {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.subtab:hover:not(.active) {
  border-color: #b6b3aa;
  background: #fbfaf6;
  color: #20201d;
}

.panel {
  display: grid;
  gap: 0.9rem;
  min-width: 0;
  border: 1px solid #2a2a27;
  border-radius: 8px;
  background: #111110;
  padding: 0.9rem;
  box-shadow: none;
}

.panel.wide {
  grid-column: span 1;
}

.today-panel {
  min-height: 15rem;
}

.panel-heading {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
}

.button,
.icon-button,
.segment,
.chip,
.day-toggle,
.workout-pill {
  border: 1px solid #343431;
  border-radius: 7px;
  background: #181817;
  color: #ebe7de;
}

.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  min-height: 2.75rem;
  padding: 0.65rem 0.9rem;
  font-weight: 760;
  white-space: nowrap;
}

.button.primary {
  border-color: #e2ded3;
  background: #e2ded3;
  color: #11110f;
}

.button.compact {
  min-height: 2.45rem;
  padding: 0.55rem 0.7rem;
}

.full {
  width: 100%;
}

input {
  width: 100%;
  min-height: 2.65rem;
  border: 1px solid #30302d;
  border-radius: 7px;
  background: #151514;
  color: #ebe7de;
  padding: 0.62rem 0.7rem;
}

input:focus {
  border-color: #d7d2c6;
  box-shadow: 0 0 0 3px rgba(215, 210, 198, 0.11);
  outline: none;
}

input::placeholder {
  color: #77746d;
}

label,
.field-label {
  display: grid;
  gap: 0.4rem;
  color: #aaa79f;
  font-size: 0.8rem;
  font-weight: 720;
}

.workout-list,
.draft-list,
.progress-list,
.session-list {
  display: grid;
  gap: 0.55rem;
}

.workout-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
  gap: 0.55rem;
}

.workout-select-card {
  display: grid;
  gap: 0.25rem;
  min-height: 4.5rem;
  border: 1px solid #d7d4ca;
  border-radius: 7px;
  background: #fffefa;
  color: #20201d;
  padding: 0.75rem;
  text-align: left;
}

.workout-select-card span {
  color: #5f5f59;
  font-size: 0.78rem;
}

.workout-select-card:hover {
  border-color: #77746c;
  background: #f3f1ea;
}

.workout-select-card.selected {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.workout-select-card.selected span {
  color: #ded9ce;
}

.workout-row,
.progress-row,
.session-card,
.draft-item,
.exercise-card,
.set-card,
.day-card {
  border: 1px solid #292926;
  border-radius: 7px;
  background: #161615;
}

.workout-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.75rem;
  align-items: center;
  padding: 0.75rem;
}

.workout-row div,
.progress-row div:first-child,
.session-card {
  display: grid;
  gap: 0.2rem;
}

.day-toggle-grid,
.week-grid,
.exercise-grid,
.chip-grid,
.checkbox-grid,
.form-grid {
  display: grid;
  gap: 0.55rem;
}

.day-toggle-grid {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.day-toggle {
  display: grid;
  gap: 0.15rem;
  min-height: 3.75rem;
  padding: 0.6rem;
  text-align: left;
}

.day-toggle span {
  color: #8f8c85;
  font-size: 0.75rem;
}

.day-toggle.selected {
  border-color: #e2ded3;
  background: #242421;
}

.week-grid {
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.day-card {
  min-height: 8rem;
  padding: 0.65rem;
}

.workout-pill {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  width: 100%;
  min-height: 2.2rem;
  margin-top: 0.45rem;
  padding: 0.45rem 0.5rem;
  text-align: left;
}

.workout-pill span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.segmented {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.35rem;
  border: 1px solid #262623;
  border-radius: 8px;
  background: #151514;
  padding: 0.3rem;
}

.segment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  min-height: 2.35rem;
}

.segment.active,
.chip.selected {
  border-color: #e2ded3;
  background: #e2ded3;
  color: #11110f;
}

.checkbox-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.check {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  border: 1px solid #292926;
  border-radius: 7px;
  background: #161615;
  padding: 0.55rem;
}

.check input {
  width: 1rem;
  min-height: 1rem;
  accent-color: #e2ded3;
}

.draft-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 0.55rem;
  align-items: center;
  padding: 0.55rem;
}

.mini-inputs {
  display: grid;
  grid-template-columns: repeat(3, 4rem);
  gap: 0.35rem;
}

.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.35rem;
  min-height: 2.35rem;
}

.icon-button.danger {
  color: #7b342b;
}

.icon-button.danger:hover {
  border-color: #9b5147;
  background: #f2dedb;
  color: #5e211b;
}

.form-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.chip-grid {
  grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
  margin-top: 0.45rem;
}

.chip {
  min-height: 2.25rem;
  padding: 0.45rem 0.55rem;
  font-weight: 720;
}

.exercise-grid {
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
}

.exercise-card {
  display: grid;
  grid-template-rows: auto auto 1fr;
  gap: 0.6rem;
  min-height: 9.75rem;
  padding: 0.75rem;
}

.exercise-card p {
  margin-bottom: 0;
  color: #ddd8ce;
}

.exercise-top {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.7rem;
}

.exercise-top h3 {
  min-width: 0;
  margin-bottom: 0;
}

.card-actions {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  white-space: nowrap;
}

.badge,
.chip-row span {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 1.65rem;
  border-radius: 999px;
  background: #252522;
  color: #d7d2c6;
  padding: 0.22rem 0.58rem;
  font-size: 0.72rem;
  line-height: 1;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  align-self: end;
  gap: 0.35rem;
}

.progress-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.75rem;
  align-items: center;
  padding: 0.7rem;
}

.progress-dashboard {
  display: grid;
  gap: 1rem;
}

.progress-chart-panel {
  width: 100%;
}

.chart-controls {
  display: grid;
  grid-template-columns: minmax(12rem, 18rem) minmax(12rem, 18rem);
  gap: 0.55rem;
  width: min(100%, 36rem);
  min-width: 0;
}

.progress-chart-panel .panel-heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 36rem);
  align-items: start;
}

.chart-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem;
}

.chart-summary div {
  display: grid;
  gap: 0.2rem;
  border: 1px solid #d7d4ca;
  border-radius: 7px;
  background: #fffefa;
  padding: 0.7rem;
}

.chart-summary span,
.chart-axis {
  color: #5f5f59;
  font-size: 0.76rem;
}

.chart-summary strong {
  color: #20201d;
  font-size: 1.05rem;
}

.chart-summary strong.positive {
  color: #23472e;
}

.chart-summary strong.negative {
  color: #6d3527;
}

.chart-wrap {
  display: grid;
  gap: 0.45rem;
}

.chart-wrap svg {
  width: 100%;
  height: auto;
  min-height: 15rem;
  border: 1px solid #d7d4ca;
  border-radius: 8px;
  background: #fffefa;
}

.chart-wrap line {
  stroke: #d2d0c7;
  stroke-width: 1.5;
}

.chart-wrap polygon {
  fill: rgba(35, 35, 31, 0.08);
}

.chart-wrap polyline {
  fill: none;
  stroke: #23231f;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 4;
}

.chart-wrap circle {
  fill: #fffefa;
  stroke: #23231f;
  stroke-width: 3;
}

.chart-axis {
  display: flex;
  justify-content: space-between;
}

.trend {
  min-width: 8rem;
  border: 1px solid #373733;
  border-radius: 7px;
  background: #1b1b19;
  color: #ebe7de;
  padding: 0.5rem 0.65rem;
  text-align: right;
  font-weight: 800;
}

.trend small {
  display: block;
  color: #aaa79f;
  font-size: 0.7rem;
}

.session-card {
  padding: 0.7rem;
}

.empty {
  margin: 0;
}

.manager-help {
  margin: 0;
  color: #5f5f59;
  font-size: 0.82rem;
}

.settings-note,
.settings-error {
  margin: 0.35rem 0 0;
  font-size: 0.78rem;
}

.settings-note {
  color: #5f5f59;
}

.settings-error {
  color: #7b342b;
}

.empty.small {
  font-size: 0.75rem;
}

.runner {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: rgba(0, 0, 0, 0.68);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 25;
  display: grid;
  place-items: start center;
  overflow: auto;
  padding: 1rem;
  background: rgba(31, 31, 28, 0.36);
}

.modal-card {
  display: grid;
  gap: 0.9rem;
  width: min(44rem, 100%);
  overflow: visible;
  border: 1px solid #d2d0c7;
  border-radius: 8px;
  background: #fbfaf6;
  margin: auto 0;
  padding: 0.9rem;
  box-shadow: 0 24px 70px rgba(48, 47, 43, 0.2);
}

.runner-card {
  display: grid;
  gap: 0.9rem;
  width: min(34rem, 100%);
  border: 1px solid #2a2a27;
  border-radius: 8px;
  background: #111110;
  padding: 0.9rem;
}

.runner-top {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.runner-top span {
  color: #aaa79f;
  font-size: 0.85rem;
}

.set-card {
  display: grid;
  gap: 0.75rem;
  padding: 0.8rem;
}

.runner-actions {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
}

@media (max-width: 1100px) {
  .app-shell {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: static;
    grid-template-columns: auto 1fr;
    grid-template-rows: auto auto;
    height: auto;
  }

  .side-stats {
    grid-column: 1 / -1;
    grid-template-columns: repeat(3, 1fr);
  }

  .nav {
    grid-template-columns: repeat(3, 1fr);
  }

  .topbar,
  .dashboard-grid {
    grid-template-columns: 1fr;
  }

  .week-grid,
  .day-toggle-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .main-pane,
  .sidebar {
    padding: 0.65rem;
  }

  .sidebar,
  .nav,
  .side-stats,
  .subtabs,
  .progress-chart-panel .panel-heading,
  .chart-controls,
  .chart-summary,
  .start-strip,
  .inline-control,
  .add-row,
  .form-grid,
  .form-grid.three,
  .checkbox-grid,
  .draft-item,
  .progress-row {
    grid-template-columns: 1fr;
  }

  .day-toggle-grid,
  .week-grid,
  .weekday-toggle-grid {
    grid-template-columns: 1fr;
  }

  .mini-inputs {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* Light accessibility theme */
:global(body) {
  color: #22221f;
  background: #f2f0ea;
}

.sidebar,
.topbar,
.panel,
.runner-card {
  border-color: #d2d0c7;
  background: #fbfaf6;
}

.sidebar {
  box-shadow: 1px 0 0 rgba(28, 28, 25, 0.03);
}

.brand,
.quick-title,
h1,
h2,
h3,
.side-stats strong,
.workout-row strong,
.progress-row strong,
.session-card strong,
.draft-item strong {
  color: #20201d;
}

.brand svg,
.panel-heading svg,
.nav-button svg,
.button svg,
.icon-button svg,
.segment svg,
.workout-pill svg {
  color: currentColor;
  stroke: currentColor;
}

.nav-button {
  color: #55554f;
}

.nav-button.active {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.nav-button:hover {
  border-color: #b6b3aa;
  background: #eeece5;
  color: #20201d;
}

.side-stats div,
.workout-row,
.progress-row,
.session-card,
.draft-item,
.exercise-card,
.set-card,
.day-card,
.check {
  border-color: #d7d4ca;
  background: #fffefa;
}

.side-stats span,
.kicker,
.empty,
.workout-row span,
.draft-item span,
.progress-row span,
.session-card span,
.session-card small,
label,
.field-label {
  color: #5f5f59;
}

.button,
.icon-button,
.segment,
.chip,
.day-toggle,
.workout-pill {
  border-color: #c9c7bd;
  background: #fbfaf6;
  color: #242420;
}

.button:hover,
.icon-button:hover,
.segment:hover,
.chip:hover,
.day-toggle:hover,
.workout-pill:hover {
  border-color: #77746c;
  background: #ece9e1;
  color: #151512;
}

.button.primary {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.button.primary:hover {
  border-color: #000;
  background: #3a3934;
  color: #fffefa;
}

.button.danger-action {
  border-color: #d9b7b1;
  background: #fff8f6;
  color: #7b342b;
}

.button.danger-action:hover {
  border-color: #9b5147;
  background: #f2dedb;
  color: #5e211b;
}

input {
  border-color: #c9c7bd;
  background: #fffefa;
  color: #20201d;
}

input:focus {
  border-color: #55554f;
  background: #fffefa;
  box-shadow: 0 0 0 3px rgba(66, 65, 59, 0.13);
}

input::placeholder {
  color: #7a7971;
}

input:disabled {
  background: #ece9e1;
  color: #77746c;
}

.segmented {
  border-color: #d7d4ca;
  background: #efede6;
}

.segment.active,
.chip.selected,
.day-toggle.selected {
  border-color: #23231f;
  background: #23231f;
  color: #fffefa;
}

.day-toggle span,
.exercise-card p,
.runner-top span {
  color: #5f5f59;
}

.workout-pill {
  background: #f7f5ef;
}

.workout-pill span {
  color: #242420;
}

.badge,
.chip-row span {
  background: #ece9e1;
  color: #3f3e39;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 1.65rem;
  padding: 0.22rem 0.58rem;
  line-height: 1;
  white-space: nowrap;
}

.trend {
  border-color: #c9c7bd;
  background: #f7f5ef;
  color: #20201d;
}

.trend.improved {
  border-color: #547c60;
  color: #23472e;
}

.trend.regressed {
  border-color: #9b695a;
  color: #6d3527;
}

.trend small {
  color: #5f5f59;
}

.runner {
  background: rgba(31, 31, 28, 0.36);
}

.set-card {
  background: #f7f5ef;
}

.icon-button.danger {
  color: #7b342b;
}

.icon-button.danger:hover {
  border-color: #9b5147;
  background: #f2dedb;
  color: #5e211b;
}

.workout-section-stack {
  display: grid;
  gap: 0.7rem;
}

.workout-section {
  display: grid;
  gap: 0.55rem;
  border: 1px solid #d7d4ca;
  border-left-width: 0.35rem;
  border-radius: 7px;
  background: #fffefa;
  padding: 0.65rem;
}

.workout-section.section-warmup {
  border-left-color: #547c60;
}

.workout-section.section-main {
  border-left-color: #363632;
}

.workout-section.section-stretch {
  border-left-color: #9b695a;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 1.8rem;
}

.section-heading span {
  color: #20201d;
  font-size: 0.78rem;
  font-weight: 850;
  letter-spacing: 0;
  text-transform: uppercase;
}

.section-heading small {
  color: #5f5f59;
  font-size: 0.74rem;
  font-weight: 720;
}

.workout-section .draft-item {
  background: #f7f5ef;
}
</style>
