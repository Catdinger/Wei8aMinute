import { Project, Task, Status, Priority, User, Importance, ProjectGroup } from './types';

// --- Date Helpers (Replacing date-fns) ---
export const addDays = (date: Date, amount: number): Date => {
  const d = new Date(date);
  d.setDate(d.getDate() + amount);
  return d;
};

export const subDays = (date: Date, amount: number): Date => addDays(date, -amount);

export const startOfMonth = (date: Date): Date => {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const endOfMonth = (date: Date): Date => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  d.setHours(23, 59, 59, 999);
  return d;
};

export const startOfWeek = (date: Date): Date => {
  const d = new Date(date);
  const day = d.getDay(); // 0 is Sunday
  const diff = d.getDate() - day; // adjust when day is sunday
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const endOfWeek = (date: Date): Date => {
  const d = startOfWeek(date);
  d.setDate(d.getDate() + 6);
  d.setHours(23, 59, 59, 999);
  return d;
};

export const startOfYear = (date: Date): Date => {
  const d = new Date(date);
  d.setMonth(0, 1);
  d.setHours(0, 0, 0, 0);
  return d;
};

export const endOfYear = (date: Date): Date => {
  const d = new Date(date);
  d.setMonth(11, 31);
  d.setHours(23, 59, 59, 999);
  return d;
};

export const addMonths = (date: Date, amount: number): Date => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + amount);
  return d;
};

export const subMonths = (date: Date, amount: number): Date => addMonths(date, -amount);

export const addWeeks = (date: Date, amount: number): Date => addDays(date, amount * 7);

export const isSameDay = (d1: Date, d2: Date): boolean => {
  return d1.getFullYear() === d2.getFullYear() &&
         d1.getMonth() === d2.getMonth() &&
         d1.getDate() === d2.getDate();
};

export const isSameMonth = (d1: Date, d2: Date): boolean => {
  return d1.getFullYear() === d2.getFullYear() &&
         d1.getMonth() === d2.getMonth();
};

export const isToday = (date: Date): boolean => isSameDay(date, new Date());

export const differenceInDays = (d1: Date, d2: Date): number => {
  const utc1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
  const utc2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
  return Math.floor((utc1 - utc2) / (1000 * 60 * 60 * 24));
};

export const eachDayOfInterval = ({ start, end }: { start: Date; end: Date }): Date[] => {
  const days = [];
  let current = new Date(start);
  while (current <= end) {
    days.push(new Date(current));
    current = addDays(current, 1);
  }
  return days;
};

export const isWithinInterval = (date: Date, { start, end }: { start: Date; end: Date }): boolean => {
  return date.getTime() >= start.getTime() && date.getTime() <= end.getTime();
};

export const getDaysInMonth = (date: Date): number => {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
};

export const differenceInCalendarWeeks = (d1: Date, d2: Date, options?: { weekStartsOn: number }): number => {
  const start1 = startOfWeek(d1);
  const start2 = startOfWeek(d2);
  return Math.round((start1.getTime() - start2.getTime()) / (7 * 24 * 60 * 60 * 1000));
};

export const differenceInCalendarMonths = (d1: Date, d2: Date): number => {
  return (d1.getFullYear() - d2.getFullYear()) * 12 + (d1.getMonth() - d2.getMonth());
};

export const min = (dates: Date[]): Date => new Date(Math.min(...dates.map(d => d.getTime())));
export const max = (dates: Date[]): Date => new Date(Math.max(...dates.map(d => d.getTime())));
export const isValid = (date: any): boolean => date instanceof Date && !isNaN(date.getTime());

export const format = (date: Date, fmt: string): string => {
  if (!isValid(date)) return '';
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  const pad = (n: number) => n < 10 ? '0' + n : n;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  const getWeek = (date: Date) => {
    const onejan = new Date(date.getFullYear(), 0, 1);
    const millisecs = date.getTime() - onejan.getTime();
    return Math.ceil((((millisecs / 86400000) + onejan.getDay() + 1) / 7));
  };

  return fmt
    .replace('yyyy', String(y))
    .replace('MMMM', months[m - 1])
    .replace('MMM', monthsShort[m - 1])
    .replace('MM', pad(m) as string)
    .replace('dd', pad(d) as string)
    .replace('d', String(d))
    .replace('w', String(getWeek(date)))
    .replace('HH', pad(date.getHours()) as string)
    .replace('mm', pad(date.getMinutes()) as string)
    .replace('ss', pad(date.getSeconds()) as string);
};

// Helper to generate offline-friendly avatars
export const generateAvatar = (name: string) => {
  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];
  const color = colors[name.length % colors.length];
  
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="#f1f5f9"/>
      <text x="50" y="50" dy=".35em" fill="${color}" font-family="sans-serif" font-size="40" text-anchor="middle" font-weight="bold">${initials}</text>
    </svg>
  `.trim();
  
  // Fix: btoa fails on Unicode strings (e.g., Chinese characters). 
  // We use encodeURIComponent + unescape to handle UTF-8 strings correctly before Base64 encoding.
  return `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
};

export const USERS: User[] = [
  { id: 'u1', workId: 'EMP-001', name: 'Alex Rivera', avatarUrl: generateAvatar('Alex Rivera'), role: 'Frontend Lead', email: 'alex@nexus.com' },
  { id: 'u2', workId: 'EMP-002', name: 'Sarah Chen', avatarUrl: generateAvatar('Sarah Chen'), role: 'Product Manager', email: 'sarah@nexus.com' },
  { id: 'u3', workId: 'EMP-003', name: 'Mike Johnson', avatarUrl: generateAvatar('Mike Johnson'), role: 'Backend Engineer', email: 'mike@nexus.com' },
  { id: 'u4', workId: 'EMP-004', name: 'Emily Davis', avatarUrl: generateAvatar('Emily Davis'), role: 'Designer', email: 'emily@nexus.com' },
];

export const MOCK_GROUPS: ProjectGroup[] = [
  { id: 'g1', name: 'Main Workspace' },
  { id: 'g2', name: 'R&D Lab' }
];

export const MOCK_PROJECTS: Project[] = [
  {
    id: 'p1',
    groupId: 'g1',
    name: 'Website Redesign',
    code: 'D101',
    description: 'Overhaul of the corporate website with new branding.',
    field: 'Web Development',
    customer: 'Acme Corp',
    startDate: subDays(new Date(), 5),
    endDate: addDays(new Date(), 25),
    status: 'Active',
    color: '#3b82f6', // blue-500
  },
  {
    id: 'p2',
    groupId: 'g1',
    name: 'Mobile App Launch',
    code: 'D102',
    description: 'Launch version 1.0 of the iOS and Android apps.',
    field: 'Mobile App',
    customer: 'Globex Inc',
    startDate: new Date(),
    endDate: addDays(new Date(), 45),
    status: 'Active',
    color: '#8b5cf6', // violet-500
  },
  {
    id: 'p3',
    groupId: 'g2',
    name: 'Q4 Marketing Strategy',
    code: 'O201',
    description: 'Plan and execute Q4 marketing campaigns.',
    field: 'Marketing',
    customer: 'Internal',
    startDate: subDays(new Date(), 10),
    endDate: addDays(new Date(), 10),
    status: 'On Hold',
    color: '#10b981', // emerald-500
  },
];

export const MOCK_TASKS: Task[] = [
  // Website Redesign Tasks
  {
    id: 't1',
    projectId: 'p1',
    title: 'Design System Update',
    status: Status.DONE,
    priority: Priority.HIGH,
    importance: Importance.HIGH,
    startDate: subDays(new Date(), 5),
    endDate: subDays(new Date(), 1),
    assignee: USERS[0],
    progress: 100,
    phase: 'Planning'
  },
  {
    id: 't2',
    projectId: 'p1',
    title: 'Homepage Mockups',
    status: Status.IN_PROGRESS,
    priority: Priority.HIGH, // Changed from CRITICAL
    importance: Importance.HIGH,
    startDate: new Date(),
    endDate: addDays(new Date(), 4),
    deadline: addDays(new Date(), 5), // Added Deadline
    assignee: USERS[1],
    progress: 60,
    phase: 'Design',
    // Added Stages
    stages: [
      { id: 's1', name: 'Wireframes', startDate: new Date(), endDate: addDays(new Date(), 2), color: '#60a5fa' },
      { id: 's2', name: 'High-Fi', startDate: addDays(new Date(), 2), endDate: addDays(new Date(), 4), color: '#3b82f6' }
    ]
  },
  {
    id: 't3',
    projectId: 'p1',
    title: 'React Component Library',
    status: Status.ON_HOLD, // Was TODO
    priority: Priority.MEDIUM,
    importance: Importance.MEDIUM,
    startDate: addDays(new Date(), 3),
    endDate: addDays(new Date(), 10),
    assignee: USERS[0],
    progress: 0,
    phase: 'Dev'
  },
  // Mobile App Tasks
  {
    id: 't4',
    projectId: 'p2',
    title: 'API Integration',
    status: Status.IN_PROGRESS,
    priority: Priority.HIGH,
    importance: Importance.HIGH,
    startDate: new Date(),
    endDate: addDays(new Date(), 7),
    assignee: USERS[2],
    progress: 30,
    phase: 'EVT',
    parts: [
        { id: 'pt1', name: 'Connector Housing', material: 'Nylon 12', volume: '12cm3', quantity: 2 },
        { id: 'pt2', name: 'Mounting Plate', material: 'Aluminum 6061', volume: '45cm3', quantity: 1 }
    ]
  },
  {
    id: 't5',
    projectId: 'p2',
    title: 'User Testing Session',
    status: Status.CANCELED, // Was TODO
    priority: Priority.MEDIUM,
    importance: Importance.HIGH,
    startDate: addDays(new Date(), 10),
    endDate: addDays(new Date(), 12),
    deadline: addDays(new Date(), 13),
    assignee: USERS[3],
    progress: 0,
    phase: 'DVT',
    parts: [
        { id: 'pt3', name: 'Prototype Case', material: 'PLA', volume: '150cm3', quantity: 5 }
    ]
  },
  // Marketing Tasks
  {
    id: 't6',
    projectId: 'p3',
    title: 'Content Calendar Draft',
    status: Status.ON_HOLD,
    priority: Priority.LOW,
    importance: Importance.LOW,
    startDate: subDays(new Date(), 8),
    endDate: subDays(new Date(), 2),
    assignee: USERS[3],
    progress: 90,
    phase: 'Planning'
  },
  // Milestone Example
  {
    id: 't7',
    projectId: 'p2',
    title: 'Alpha Release',
    status: Status.IN_PROGRESS, // Was TODO
    priority: Priority.HIGH, // Changed from CRITICAL
    importance: Importance.HIGH,
    startDate: addDays(new Date(), 15),
    endDate: addDays(new Date(), 15),
    assignee: USERS[2],
    progress: 0,
    phase: 'Release'
    // removed isMilestone
  }
];

export const COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];