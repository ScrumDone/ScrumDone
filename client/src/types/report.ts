import type { AssignmentLabel, AssignmentPriority, AssignmentStatus } from './assignment';
import type { UserSummary } from './user';

/**
 * Świeżo wygenerowany raport. Backend trzyma jego kopię przez 24 h pod `reportId`,
 * a zapis (POST /api/reports/save/{reportId}) zmienia ją w trwałą.
 */
export type ReportEnvelope<T> = {
  reportId: string;
  isSaved: boolean;
  data: T;
};

/** Rodzaj raportu po stronie backendu. Widok dobiera do niego renderSavedReport. */
export type SavedReportType = 'Workload' | 'Sprints' | 'SprintsVelocity' | 'Completed' | 'SprintBurnup' | 'ProjectsAtRisk';

/** Element listy GET /api/reports/all (bez treści raportu). */
export type SavedReportSummary = {
  id: string;
  name: string;
  type: SavedReportType;
  /** Null, gdy konto autora zostało usunięte. */
  author: UserSummary | null;
  createdAt: string;
};

/** GET /api/reports/{reportId} */
export type SavedReportDto = SavedReportSummary & {
  /** Treść raportu jako tekst JSON: to samo, co `data` w ReportEnvelope. */
  dataJson: string;
};

/** Skrócone dane projektu w nagłówku raportu. */
export type ShortProjectSummary = {
  id: string;
  name: string;
};

// --- Raport 1: projekty zagrożone opóźnieniem ---

/** 'No Schedule' = projekt bez daty startu albo planowanego końca, więc kondycji nie da się ocenić. */
export type ProjectRiskStatus = 'AtRisk' | 'Watch' | 'OnTrack' | 'No Schedule';

export type ProjectAtRiskItem = {
  projectId: string;
  name: string;
  hexColor: string;
  /** Data bez godziny (yyyy-MM-dd). Przy 'No Schedule' może być pusta: 0001-01-01. */
  startDate: string;
  /** Data bez godziny (yyyy-MM-dd). Przy 'No Schedule' może być pusta: 0001-01-01. */
  plannedEndDate: string;
  /** Ile procent czasu projektu minęło (0–100). Przy 'No Schedule' zawsze 0. */
  timeElapsedPct: number;
  /** Ile procent godzin z estymat jest zrobione (0–100). */
  workDonePct: number;
  doneHours: number;
  totalHours: number;
  remainingHours: number;
  /** Null, gdy nic jeszcze nie zrobiono albo projekt nie ma terminów, więc nie ma z czego liczyć tempa. */
  forecastEndDate: string | null;
  /** Dni prognozy po planowanym końcu. 0, gdy projekt zdąży albo prognozy nie ma. */
  delayDays: number;
  status: ProjectRiskStatus;
  /** Zadania bez estymaty. Nie wchodzą do godzin, więc zaniżają obraz projektu. */
  unestimatedCount: number;
};

/** GET /api/reports/risks-report */
export type ReportProjectsAtRiskDto = {
  generatedAt: string;
  /** Projekty bez terminów ('No Schedule') nie są tu liczone. */
  summary: {
    atRisk: number;
    watch: number;
    onTrack: number;
  };
  projects: ProjectAtRiskItem[];
};

// --- Raport 2: podsumowanie sprintu ---

/** Liczba zadań i suma ich estymat. */
export type TaskMetric = {
  count: number;
  hours: number;
};

/** Nazwa z kolorem z bazy, np. status albo priorytet. */
export type ColorBadge = {
  name: string;
  hexColor: string;
};

export type StatusBreakdown = {
  statusId: string;
  name: string;
  hexColor: string;
  count: number;
};

export type BurnupPoint = {
  /** Dzień sprintu, od 1. */
  day: number;
  date: string;
  /** Suma estymat zadań dodanych do sprintu do tego dnia. */
  scopeHours: number;
  /** Suma estymat zadań ukończonych do tego dnia. Dla przyszłych dni powtarza ostatnią wartość. */
  doneHours: number;
};

export type ScopeChange = {
  day: number;
  /** Dodatnie = zakres urósł. */
  deltaHours: number;
};

export type UnfinishedAssignment = {
  id: string;
  name: string;
  status: ColorBadge;
  priority: ColorBadge | null;
  dueDate: string | null;
  isOverdue: boolean;
};

/** GET /api/reports/burnup-report/{sprintId} */
export type ReportSprintBurnupDto = {
  sprint: {
    id: string;
    /** Null, gdy sprint nie ma nazwy (w bazie jest opcjonalna). */
    name: string | null;
    startDate: string;
    endDate: string;
  };
  project: ShortProjectSummary;
  generatedAt: string;
  /** Wszystkie zadania sprintu. */
  planned: TaskMetric;
  /** Zadania w statusie Done. */
  done: TaskMetric;
  /** Zrobione godziny ÷ zaplanowane, a bez estymat zrobione zadania ÷ wszystkie. */
  completionPct: number;
  /** Niedokończone zadania z terminem w przeszłości. */
  overdueCount: number;
  statusBreakdown: StatusBreakdown[];
  /** Punkt na każdy dzień sprintu, także przyszły. */
  burnup: BurnupPoint[];
  scopeChanges: ScopeChange[];
  /** Najpierw po terminie, potem według terminu. */
  unfinished: UnfinishedAssignment[];
  unfinishedTotal: number;
};

// --- Raport 3: tempo zespołu i prognoza ---

export type SprintVelocitySummary = {
  id: string;
  /** Null, gdy sprint nie ma nazwy (w bazie jest opcjonalna). */
  name: string | null;
  startDate: string;
  endDate: string;
  plannedHours: number;
  doneHours: number;
};

/** GET /api/reports/sprints-velocity/{projectId} */
export type ReportVelocityDto = {
  createdAt: string;
  project: ShortProjectSummary;
  /** Zakończone sprinty, od najstarszego do najnowszego. */
  sprints: SprintVelocitySummary[];
  averageVelocityHours: number;
  minVelocityHours: number;
  maxVelocityHours: number;
  backlogRemainingHours: number;
  /** 0 także wtedy, gdy prognozy nie da się policzyć (forecastFinishDate === null). */
  sprintsRemaining: number;
  sprintLengthDays: number;
  /** Termin ustawiony w projekcie. Null, gdy projekt go nie ma. */
  expectedFinishDate: string | null;
  /** Null, gdy została praca, ale średnie tempo wynosi 0. */
  forecastFinishDate: string | null;
  /** Dodatnie = opóźnienie, ujemne = przed terminem. Null, gdy brakuje jednej z dat. */
  delayDays: number | null;
};

// --- Raport 4: co zostało zrobione ---

/** Zadanie w raporcie (AssignmentListItemDto z backendu). Nie ma daty ukończenia. */
export type CompletedAssignment = {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  /** Ostatnia zmiana zadania. Najbliższe dacie ukończenia, co zwraca endpoint, ale nie to samo. */
  updatedAt: string;
  dueDate: string | null;
  timeEstimate: number | null;
  status: AssignmentStatus;
  priority: AssignmentPriority | null;
  assignees: UserSummary[];
  labels: AssignmentLabel[];
  projectId: string;
  projectName: string;
  sprintId: string | null;
};

export type CompletedProject = {
  projectId: string;
  name: string;
  completedCount: number;
  estimateHours: number;
  /** Od najpóźniej ukończonego. */
  assignments: CompletedAssignment[];
};

/** GET /api/reports/completed-report */
export type ReportCompletedDto = {
  createdAt: string;
  /** Null = bez ograniczenia z tej strony. */
  period: { from: string | null; to: string | null };
  /** Nazwy wybranej firmy, projektu i osoby, null gdy filtra nie było. */
  scope: {
    companyId: string | null;
    companyName: string | null;
    projectId: string | null;
    projectName: string | null;
    userId: string | null;
    userName: string | null;
  };
  totals: {
    completedCount: number;
    estimateHours: number;
    projectCount: number;
  };
  /** Projekty w kolejności alfabetycznej. */
  projects: CompletedProject[];
};

// --- Raport 5: ile pracy wziąć do następnego sprintu ---

export type SprintReportStatus = 'OK' | 'Overloaded' | 'Underloaded' | 'No Historical Data';

export type MiniSprintSummary = {
  id: string;
  /** Null, gdy sprint nie ma nazwy (w bazie jest opcjonalna). */
  name: string | null;
};

export type PastSprintSummary = {
  id: string;
  /** Null, gdy sprint nie ma nazwy (w bazie jest opcjonalna). */
  name: string | null;
  totalHours: number;
};

/** GET /api/reports/sprints/{id}. Uwaga: id sprintu, choć backend nazywa parametr projectId. */
export type ReportSprintsDto = {
  createdAt: string;
  sprint: MiniSprintSummary;
  project: ShortProjectSummary;
  recommendedMinHours: number;
  recommendedMaxHours: number;
  averageSprintHours: number;
  plannedHours: number;
  plannedCount: number;
  /** Godziny ponad recommendedMaxHours. 0, gdy sprint nie jest przeciążony. */
  overloadHours: number;
  status: SprintReportStatus;
  /** Poprzednie sprinty, od najnowszego do najstarszego. */
  pastSprints: PastSprintSummary[];
};

// --- Raport 6: obciążenie zespołu ---

export type UserWorkloadStatus = 'OK' | 'Overloaded' | 'Underloaded';

export type ProjectsBasics = {
  projectName: string;
  projectId: string;
};

export type WorkloadPerProject = {
  projectName: string;
  projectId: string;
  hours: number;
  count: number;
};

export type UserWorkload = {
  userSummary: UserSummary;
  capacityHours: number;
  openHours: number;
  openCount: number;
  byProject: WorkloadPerProject[];
  userStatus: UserWorkloadStatus;
};

/** GET /api/reports/workload */
export type ReportWorkloadDto = {
  generatedAt: string;
  capacityHours: number;
  /** Null = raport ze wszystkich projektów. */
  projectName: string | null;
  /** Wszystkie projekty, w których członkowie zespołu mają zadania w trwających sprintach. */
  projects: ProjectsBasics[];
  usersWorkloads: UserWorkload[];
};
