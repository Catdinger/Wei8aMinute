
export enum Status {
  IN_PROGRESS = 'In Progress',
  DONE = 'Done',
  ON_HOLD = 'On Hold',
  CANCELED = 'Canceled',
}

export enum Priority {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
}

export enum Importance {
  LOW = 'Low',
  MEDIUM = 'Medium',
  HIGH = 'High',
}

export type Language = 'en' | 'zh';

export interface User {
  id: string;
  workId: string;
  name: string;
  avatarUrl: string;
  role: string;
  email: string;
}

export interface TaskStage {
  id: string;
  name: string;
  startDate: Date;
  endDate: Date;
  color?: string;
}

export interface ProjectPart {
  id: string;
  name: string; // e.g. "Housing", "Gear"
  material: string; // e.g. "PLA", "Aluminum", "Nylon"
  volume?: string; // e.g. "150cm3"
  quantity?: number;
}

export interface ProjectGroup {
  id: string;
  name: string;
}

// "Task" in code is now visually "Project" in UI
export interface Task {
  id: string;
  projectId: string; // References the "Program"
  title: string;
  description?: string;
  status: Status;
  priority: Priority;
  importance: Importance;
  startDate: Date;
  endDate?: Date; // Made optional
  deadline?: Date; // New field for deadline
  stages?: TaskStage[]; // New field for multiple bars
  parts?: ProjectPart[]; // New field for multiple parts/materials
  assignee?: User;
  progress: number; // 0-100
  phase?: string; // e.g. DVT, EVT, Planning
  customValues?: Record<string, string>; // Dynamic fields for "Add category" feature
  isStarred?: boolean; // "Started" / Starred status
  estimatedCost?: string; // New field
  actualCost?: string; // New field
}

// "Project" in code is now visually "Program" in UI
export interface Project {
  id: string;
  groupId: string; // References the ProjectGroup
  name: string;
  code: string; // New field for Project Code (e.g. D101)
  description: string;
  field: string; // "Field (of the end product)"
  customer?: string;
  startDate: Date;
  endDate: Date;
  status: 'Active' | 'Completed' | 'On Hold';
  color: string;
}

export interface ChangeLogEntry {
  id: string;
  timestamp: Date;
  action: string;
  details: string;
  user?: string; // Could be current user if auth existed
}

export type ViewMode = 'dashboard' | 'gantt' | 'calendar' | 'projects_spreadsheet' | 'staff';

export interface AIPlanResponse {
  projectName: string;
  tasks: {
    title: string;
    description: string;
    startOffsetDays: number;
    durationDays: number;
    priority: string;
  }[];
}