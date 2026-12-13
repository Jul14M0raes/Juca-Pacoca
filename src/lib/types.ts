export type Repeat =
  | { kind: 'daily' }
  | { kind: 'weekly'; days: number[] } // 0 = domingo ... 6 = sábado
  | { kind: 'monthly'; day: number } // 1..31, ancorado nesse dia
  | { kind: 'every'; days: number }; // a cada N dias

export type List = { id: string; name: string; color?: string | null; cover_path?: string | null; about?: string | null }; // color: nome da paleta em board.ts; cover_path: foto no bucket anexos; about preenchido = é projeto

export type ChecklistItem = { text: string; done: boolean };
export type Task = {
  checklist?: ChecklistItem[] | null; // subitens da tarefa
  id: string;
  list_id: string | null;
  title: string;
  due_date: string | null;
  due_time: string | null;
  done_at: string | null;
  repeat: Repeat | null;
  remind_minutes: number | null;
  status?: 'todo' | 'doing'; // etapa no quadro; concluída é done_at
};

export type EventCategory = 'geral' | 'escola' | 'aniversario';

export type EventItem = {
  id: string;
  list_id: string | null;
  title: string;
  date: string;
  time: string | null;
  yearly: boolean;
  end_date?: string | null; // último dia de um evento de vários dias; null = um dia só
  deadline?: boolean; // prazo importante: contagem regressiva no Início e avisos 30, 7 e 1 dia antes
  category: EventCategory;
  subject: string | null;
  remind_minutes: number | null;
};

export type Routine = {
  id: string;
  list_id: string | null;
  title: string;
  weekdays: number[];
  time: string;
  start_date: string;
  end_kind: 'date' | 'count' | 'none';
  end_date: string | null;
  session_count: number | null;
  remind_minutes: number | null;
};

// new_date null = sessão pulada
export type RoutineException = { routine_id: string; original_date: string; new_date: string | null };

export type InboxItem = { id: string; client_id: string; text: string; url: string | null; created_at: string };
export type LinkItem = { id: string; list_id: string; title: string; url: string };
// Fichamento de leitura: dados da referência guardados junto da anotação.
export type Ref = { authors?: string; year?: string; source?: string; doi?: string; url?: string; use?: string }; // source: revista, editora ou evento
export type Note = { id: string; list_id: string | null; title: string; body: string; created_at?: string; ref?: Ref | null };
export type Account = { id: string; service: string; url: string | null; login: string | null; note: string | null };

// Fase 2: dinheiro e certificados. amount null = valor varia (perguntado ao pagar).
export type Bill = { id: string; name: string; due_day: number; amount: number | null; remind_days: number | null; active: boolean; created_at?: string };
// Entrada de dinheiro: bolsa, salário (mensal, com fim opcional) ou um valor avulso no mês da data.
export type Income = { id: string; name: string; amount: number; monthly: boolean; date: string; end_date: string | null };
export type Expense = { id: string; date: string; description: string; amount: number; category: string; subscription_id?: string | null }; // subscription_id: pagamento daquela assinatura
export type IncomeReceipt = { income_id: string; month: string; amount: number | null }; // month = 'YYYY-MM-01'
export type BillPayment = { bill_id: string; month: string; amount: number | null }; // month = 'YYYY-MM-01'
// start_date ancora o dia (e, se anual, o mês) da cobrança.
export type Subscription = { id: string; name: string; amount: number; yearly: boolean; start_date: string; active: boolean; remind_days: number | null };
export type Certificate = { id: string; name: string; institution: string | null; date: string | null; hours: number | null; file_path: string | null };

export type Session = {
  routine_id: string;
  title: string;
  date: string;
  time: string;
  number: number;
  total: number | null;
  list_id: string | null;
};

export type AgendaItem = {
  kind: 'task' | 'event' | 'routine' | 'bill' | 'subscription' | 'holiday';
  id: string;
  title: string;
  time: string | null;
  list_id: string | null;
  subtitle: string | null;
  date: string;
};

export type Day = { date: string; label: string; items: AgendaItem[] };

export type AgendaData = {
  tasks: Task[]; events: EventItem[]; routines: Routine[]; exceptions: RoutineException[];
  // Fase 2 (opcionais: o cache salvo antes dela não tem esses campos).
  bills?: Bill[]; subscriptions?: Subscription[]; payments?: BillPayment[];
};

// Vitrine de oportunidades (editais, competições, prêmios) que o Claude preenche pelo conector.
export type Region = 'ro' | 'norte' | 'brasil' | 'fora';
export type Opportunity = {
  id: string;
  list_id: string | null; // projeto que combina
  title: string;
  kind: 'edital' | 'competicao' | 'premio' | 'outro';
  org: string | null;
  region: Region;
  url: string;
  deadline: string | null; // null = prazo não confirmado na página oficial
  value: string | null;
  requirements: string[];
  why: string;
  status: 'nova' | 'interesse' | 'descartada';
  discard_reason: string | null;
  checked_on: string;
  task_id: string | null;
  created_at: string;
};
export type Profile = { about: string; interests: string; region_order: string; avoid: string; last_search_at: string | null; last_search_new: number | null };
