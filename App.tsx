import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import DashboardView from './components/DashboardView';
import { GanttView } from './components/GanttView';
import CalendarView from './components/CalendarView';
import StaffView from './components/StaffView';
import ProjectsSpreadsheet from './components/ProjectsSpreadsheet';
import { ViewMode, Project, Task, Status, Priority, Language, Importance, User, ChangeLogEntry, ProjectGroup } from './types';
import { MOCK_PROJECTS, MOCK_TASKS, COLORS, USERS, MOCK_GROUPS } from './constants';
import { addDays } from './constants';
import { t } from './translations';
import { RotateCcw, Download, UploadCloud, Trash, Plus, X, Layers } from 'lucide-react';
import { WorkspaceModal, DeleteConfirmDialog } from './components/WorkspaceDialogs';
import { ResetWizard } from './components/ResetWizard';

// --- LocalStorage Helper Functions ---
const STORAGE_KEYS = {
  PROJECTS: 'wei8_projects',
  TASKS: 'wei8_tasks',
  USERS: 'wei8_users',
  COLUMNS: 'wei8_columns',
  LOGS: 'wei8_logs',
  LANG: 'wei8_lang',
  GROUPS: 'wei8_groups'
};

const dateReviver = (key: string, value: any) => {
  // Regex to detect ISO 8601 date strings
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value);
  }
  return value;
};

const loadFromStorage = <T,>(key: string, fallback: T): T => {
  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      return JSON.parse(saved, dateReviver);
    }
  } catch (e) {
    console.error(`Error loading ${key} from storage:`, e);
  }
  return fallback;
};

// Safe Save Function
const saveToStorage = (key: string, data: any) => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e: any) {
    if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      console.warn(`LocalStorage quota exceeded while saving ${key}. Data not saved.`);
    } else {
      console.error(`Error saving ${key}:`, e);
    }
  }
};

// Helper for date sanitization
const ensureDate = (d: any): Date => {
  if (d instanceof Date) return d;
  if (typeof d === 'string') {
      const parsed = new Date(d);
      return isNaN(parsed.getTime()) ? new Date() : parsed;
  }
  return new Date(); // Fallback
};

const ensureDateOptional = (d: any): Date | undefined => {
  if (d === null || d === undefined) return undefined;
  if (d instanceof Date) return d;
  if (typeof d === 'string') {
      const parsed = new Date(d);
      return isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
};

interface HistoryState {
  projects: Project[];
  tasks: Task[];
  users: User[];
  groups: ProjectGroup[];
}

function App() {
  const [currentView, setCurrentView] = useState<ViewMode>('dashboard');
  
  // Load Language preference
  const [lang, setLang] = useState<Language>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.LANG);
    return (saved === 'en' || saved === 'zh') ? (saved as Language) : 'zh';
  });

  // Groups State
  const [groups, setGroups] = useState<ProjectGroup[]>(() => 
    loadFromStorage(STORAGE_KEYS.GROUPS, MOCK_GROUPS)
  );
  
  // Active Tab State (default to 'summary' for all)
  const [activeGroupId, setActiveGroupId] = useState<string>('summary');

  // Load Projects
  const [projects, setProjects] = useState<Project[]>(() => {
    const loaded = loadFromStorage<Project[]>(STORAGE_KEYS.PROJECTS, MOCK_PROJECTS);
    // Migration: If projects have no groupId, assign them to the first group
    const defaultGroupId = MOCK_GROUPS[0]?.id || 'g1';
    return loaded.map(p => ({
        ...p,
        startDate: ensureDate(p.startDate),
        endDate: ensureDate(p.endDate),
        groupId: p.groupId || defaultGroupId
    }));
  });
  
  // Load Tasks
  const [tasks, setTasks] = useState<Task[]>(() => {
    const loaded = loadFromStorage<Task[]>(STORAGE_KEYS.TASKS, MOCK_TASKS);
    return loaded.map(t => ({
        ...t,
        startDate: ensureDate(t.startDate),
        endDate: ensureDateOptional(t.endDate),
        deadline: ensureDateOptional(t.deadline),
        stages: t.stages?.map(s => ({
            ...s,
            startDate: ensureDate(s.startDate),
            endDate: ensureDate(s.endDate)
        }))
    }));
  });
  
  // Load Users
  const [users, setUsers] = useState<User[]>(() => 
    loadFromStorage(STORAGE_KEYS.USERS, USERS)
  );
  
  const [searchQuery, setSearchQuery] = useState('');
  
  // Load Custom Columns
  const [customColumns, setCustomColumns] = useState<string[]>(() => 
    loadFromStorage(STORAGE_KEYS.COLUMNS, [])
  );

  // Load Change Log
  const [changeLog, setChangeLog] = useState<ChangeLogEntry[]>(() => {
    const loaded = loadFromStorage<ChangeLogEntry[]>(STORAGE_KEYS.LOGS, []);
    return loaded.map(l => ({
        ...l,
        timestamp: ensureDate(l.timestamp)
    }));
  });

  // History State for Undo
  const [history, setHistory] = useState<HistoryState[]>([]);
  
  // Backup Input Ref
  const backupInputRef = useRef<HTMLInputElement>(null);

  // Modal States for Workspace Actions
  const [workspaceModal, setWorkspaceModal] = useState<{ isOpen: boolean; mode: 'create' | 'edit'; groupId?: string; initialValue?: string }>({
    isOpen: false, mode: 'create'
  });
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; groupId?: string; groupName?: string }>({
    isOpen: false
  });
  const [resetWizardOpen, setResetWizardOpen] = useState(false);

  // --- Persistence Effects ---
  useEffect(() => { saveToStorage(STORAGE_KEYS.PROJECTS, projects); }, [projects]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.TASKS, tasks); }, [tasks]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.USERS, users); }, [users]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.COLUMNS, customColumns); }, [customColumns]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.LOGS, changeLog); }, [changeLog]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.LANG, lang); }, [lang]);
  useEffect(() => { saveToStorage(STORAGE_KEYS.GROUPS, groups); }, [groups]);

  // --- MIGRATION: REMOVE 3DP SN ---
  useEffect(() => {
    if (customColumns.includes('3DP SN')) {
        setCustomColumns(prev => prev.filter(c => c !== '3DP SN'));
    }
  }, []);

  // --- UNDO LOGIC: Capture state BEFORE mutation ---
  const addToHistory = () => {
    // Deep copy current state
    const currentState: HistoryState = {
      projects: JSON.parse(JSON.stringify(projects)),
      tasks: JSON.parse(JSON.stringify(tasks)),
      users: JSON.parse(JSON.stringify(users)),
      groups: JSON.parse(JSON.stringify(groups))
    };
    
    setHistory(prev => {
        const newHistory = [...prev, currentState];
        return newHistory.length > 50 ? newHistory.slice(1) : newHistory;
    });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const lastState = history[history.length - 1];
    
    const restoreProjects = lastState.projects.map(p => ({
        ...p,
        startDate: ensureDate(p.startDate),
        endDate: ensureDate(p.endDate)
    }));

    const restoreTasks = lastState.tasks.map(t => ({
        ...t,
        startDate: ensureDate(t.startDate),
        endDate: ensureDateOptional(t.endDate),
        deadline: ensureDateOptional(t.deadline),
        stages: t.stages?.map(s => ({
            ...s,
            startDate: ensureDate(s.startDate),
            endDate: ensureDate(s.endDate)
        }))
    }));

    setProjects(restoreProjects);
    setTasks(restoreTasks);
    setUsers(lastState.users);
    setGroups(lastState.groups);
    
    // Remove last entry
    setHistory(prev => prev.slice(0, -1));
    addLogEntry('Undo', 'Reverted to previous state');
  };

  // Keyboard Shortcut for Undo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [history]);

  const addLogEntry = (action: string, details: string) => {
    setChangeLog(prev => {
        const newEntry = {
            id: `log-${Date.now()}`,
            timestamp: new Date(),
            action,
            details
        };
        return [newEntry, ...prev].slice(0, 50);
    });
  };

  // --- Tabs / Group Management Handlers (using Modals) ---
  const handleAddGroupClick = () => {
     setWorkspaceModal({ isOpen: true, mode: 'create', initialValue: '' });
  };

  const handleEditGroupClick = (id: string, name: string) => {
     setWorkspaceModal({ isOpen: true, mode: 'edit', groupId: id, initialValue: name });
  };

  const handleDeleteGroupClick = (id: string, name: string) => {
      if (groups.length <= 1) {
          alert(lang === 'zh' ? '至少保留一个工作区' : 'You must have at least one workspace.');
          return;
      }
      setDeleteConfirm({ isOpen: true, groupId: id, groupName: name });
  };

  const onWorkspaceModalSave = (name: string) => {
      if (!name.trim()) return;
      if (workspaceModal.mode === 'create') {
          addToHistory();
          const newGroup = { id: `g-${Date.now()}`, name: name.trim() };
          setGroups(prev => [...prev, newGroup]);
          setActiveGroupId(newGroup.id);
          addLogEntry('Add Group', `Created workspace "${name}"`);
      } else if (workspaceModal.mode === 'edit' && workspaceModal.groupId) {
          addToHistory();
          setGroups(prev => prev.map(g => g.id === workspaceModal.groupId ? { ...g, name: name.trim() } : g));
          addLogEntry('Rename Group', `Renamed workspace to "${name}"`);
      }
      setWorkspaceModal({ isOpen: false, mode: 'create' });
  };
  
  const onDeleteConfirmAction = () => {
      if (deleteConfirm.groupId) {
          const groupId = deleteConfirm.groupId;
          addToHistory();
          setGroups(prev => prev.filter(g => g.id !== groupId));
          setProjects(prev => prev.filter(p => p.groupId !== groupId));
          // Task cleanup
          const projectIdsToDelete = projects.filter(p => p.groupId === groupId).map(p => p.id);
          setTasks(prev => prev.filter(t => !projectIdsToDelete.includes(t.projectId)));

          if (activeGroupId === groupId) {
              const remaining = groups.filter(g => g.id !== groupId);
              setActiveGroupId(remaining.length > 0 ? remaining[0].id : 'summary');
          }
          addLogEntry('Delete Group', `Deleted workspace "${deleteConfirm.groupName}"`);
      }
      setDeleteConfirm({ isOpen: false });
  };

  // --- ORPHAN PROJECT CLEANUP ---
  useEffect(() => {
    if (projects.length >= 0) { 
        const activeProjectIds = new Set(projects.map(p => p.id));
        setTasks(prevTasks => {
            const validTasks = prevTasks.filter(t => activeProjectIds.has(t.projectId));
            return validTasks;
        });
    }
  }, [projects]);

  // Toggle Language
  const toggleLanguage = () => {
    setLang(prev => prev === 'en' ? 'zh' : 'en');
  };

  // --- Backup & Restore ---
  const handleBackup = () => {
    const data = {
      version: 2, 
      timestamp: new Date().toISOString(),
      store: {
        [STORAGE_KEYS.PROJECTS]: projects,
        [STORAGE_KEYS.TASKS]: tasks,
        [STORAGE_KEYS.USERS]: users,
        [STORAGE_KEYS.COLUMNS]: customColumns,
        [STORAGE_KEYS.LOGS]: changeLog,
        [STORAGE_KEYS.LANG]: lang,
        [STORAGE_KEYS.GROUPS]: groups
      }
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wei8_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRestoreClick = () => {
    backupInputRef.current?.click();
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const json = event.target?.result as string;
        const backup = JSON.parse(json, dateReviver);

        if (!backup.store) throw new Error("Invalid backup");

        const store = backup.store;
        
        if (store[STORAGE_KEYS.GROUPS]) setGroups(store[STORAGE_KEYS.GROUPS]);
        
        if (store[STORAGE_KEYS.PROJECTS]) {
            const restoredProjects = store[STORAGE_KEYS.PROJECTS].map((p: any) => ({
                ...p,
                startDate: ensureDate(p.startDate),
                endDate: ensureDate(p.endDate)
            }));
            setProjects(restoredProjects);
        }

        if (store[STORAGE_KEYS.TASKS]) {
            const restoredTasks = store[STORAGE_KEYS.TASKS].map((t: any) => ({
                ...t,
                startDate: ensureDate(t.startDate),
                endDate: ensureDateOptional(t.endDate),
                deadline: ensureDateOptional(t.deadline),
                stages: t.stages?.map((s: any) => ({
                    ...s,
                    startDate: ensureDate(s.startDate),
                    endDate: ensureDate(s.endDate)
                }))
            }));
            setTasks(restoredTasks);
        }

        if (store[STORAGE_KEYS.USERS]) setUsers(store[STORAGE_KEYS.USERS]);
        if (store[STORAGE_KEYS.COLUMNS]) setCustomColumns(store[STORAGE_KEYS.COLUMNS]);
        if (store[STORAGE_KEYS.LOGS]) {
            const restoredLogs = store[STORAGE_KEYS.LOGS].map((l: any) => ({
                ...l,
                timestamp: ensureDate(l.timestamp)
            }));
            setChangeLog(restoredLogs);
        }
        if (store[STORAGE_KEYS.LANG]) setLang(store[STORAGE_KEYS.LANG]);

        alert("Backup restored successfully!");
      } catch (err) {
        console.error("Restore failed:", err);
        alert("Failed to restore backup.");
      }
    };
    reader.readAsText(file);
    if (backupInputRef.current) backupInputRef.current.value = '';
  };

  const handleWizardReset = (options: { clearProjects: boolean; clearStaff: boolean; factoryReset: boolean }) => {
    if (options.factoryReset) {
        localStorage.clear();
        window.location.reload();
        return;
    }

    addToHistory();

    if (options.clearProjects) {
        setProjects([]);
        setTasks([]);
        setGroups([{ id: 'g1', name: lang === 'zh' ? '主工作区' : 'Main Workspace' }]);
        setActiveGroupId('g1');
        setCustomColumns([]);
        addLogEntry('Reset', 'Cleared projects data');
    }

    if (options.clearStaff) {
        setUsers([]);
        // Unassign tasks if projects are NOT cleared
        if (!options.clearProjects) {
            setTasks(prev => prev.map(t => ({ ...t, assignee: undefined })));
        }
        addLogEntry('Reset', 'Cleared staff data');
    }
  };

  // --- CRUD Handlers ---
  const handleUpdateTask = (updatedTask: Task) => {
    addToHistory();
    setTasks(prev => prev.map(t => t.id === updatedTask.id ? updatedTask : t));
    addLogEntry('Update Project', `Updated project "${updatedTask.title}"`);
  };

  const handleReorderTasks = (reorderedTasks: Task[]) => {
    addToHistory();
    setTasks(reorderedTasks);
    addLogEntry('Reorder Projects', 'Reordered project list');
  };

  const handleSaveTask = (savedTask: Task) => {
    addToHistory();
    const exists = tasks.find(t => t.id === savedTask.id);
    if (exists) {
      setTasks(prev => prev.map(t => t.id === savedTask.id ? savedTask : t));
      addLogEntry('Update Project', `Updated project "${savedTask.title}"`);
    } else {
      setTasks(prev => [...prev, savedTask]);
      addLogEntry('Create Project', `Created new project "${savedTask.title}"`);
    }
  };

  const handleCreateNewProjectEntry = () => {
    addToHistory();
    
    // Determine target group
    let targetGroupId = activeGroupId;
    if (targetGroupId === 'summary') {
        // Default to first group if in summary
        targetGroupId = groups.length > 0 ? groups[0].id : 'g1';
    }

    // 1. Determine new unique code
    const existingCodes = new Set(projects.map(p => p.code));
    let newCodePrefix = 'D';
    let newCodeNum = 101;

    // Try to infer pattern from the last added project
    const groupProjects = projects.filter(p => p.groupId === targetGroupId);
    if (groupProjects.length > 0) {
        const lastProject = groupProjects[groupProjects.length - 1];
        const match = lastProject.code.match(/^([A-Za-z]+[-_]?)(\d+)$/);
        if (match) {
            newCodePrefix = match[1];
        }
    }

    // Find max number for this prefix
    let maxNum = 0;
    projects.forEach(p => {
        if (p.code.startsWith(newCodePrefix)) {
             const match = p.code.match(/^([A-Za-z]+[-_]?)(\d+)$/);
             if (match && match[1] === newCodePrefix) {
                 const num = parseInt(match[2]);
                 if (num > maxNum) maxNum = num;
             }
        }
    });

    if (maxNum > 0) newCodeNum = maxNum + 1;
    else if (newCodePrefix === 'D' && maxNum === 0) newCodeNum = 101; 
    else newCodeNum = 1;

    let newCode = `${newCodePrefix}${newCodeNum}`;
    while (existingCodes.has(newCode)) {
        newCodeNum++;
        newCode = `${newCodePrefix}${newCodeNum}`;
    }

    // 2. Create new Project (Program)
    const newProjectId = `p-${Date.now()}`;
    const newProject: Project = {
      id: newProjectId,
      groupId: targetGroupId,
      name: 'New Project',
      code: newCode,
      description: '',
      field: 'General',
      customer: '',
      status: 'Active',
      startDate: new Date(),
      endDate: addDays(new Date(), 14),
      color: COLORS[projects.length % COLORS.length]
    };

    // 3. Create new Task (Project Item)
    const newTask: Task = {
       id: `t-${Date.now()}`,
       projectId: newProjectId,
       title: 'New Project Item',
       status: Status.IN_PROGRESS,
       priority: Priority.MEDIUM,
       importance: Importance.MEDIUM,
       startDate: new Date(),
       endDate: undefined,
       progress: 0,
       phase: 'DFAM',
       parts: [] // Initialize parts
    };

    setProjects(prev => [...prev, newProject]);
    setTasks(prev => [...prev, newTask]);
    addLogEntry('Create Entry', `Created new entry with code ${newCode}`);
    
    return newTask;
  };

  const handleDeleteTask = (taskId: string) => {
    addToHistory();
    const taskToDelete = tasks.find(t => t.id === taskId);
    const taskTitle = taskToDelete?.title || 'Unknown';
    setTasks(prev => prev.filter(t => t.id !== taskId));
    addLogEntry('Delete Project', `Deleted project "${taskTitle}"`);
  };

  // User Management
  const handleAddUser = (user: User) => {
    addToHistory();
    setUsers(prev => [...prev, user]);
    addLogEntry('Add Staff', `Added staff member "${user.name}"`);
  };

  const handleUpdateUser = (updatedUser: User) => {
    addToHistory();
    setUsers(prev => prev.map(u => u.id === updatedUser.id ? updatedUser : u));
    setTasks(prev => prev.map(t => t.assignee?.id === updatedUser.id ? { ...t, assignee: updatedUser } : t));
    addLogEntry('Update Staff', `Updated staff member "${updatedUser.name}"`);
  };

  const handleDeleteUser = (userId: string) => {
    addToHistory();
    const userName = users.find(u => u.id === userId)?.name || 'Unknown';
    setUsers(prev => prev.filter(u => u.id !== userId));
    // Unassign tasks
    setTasks(prev => prev.map(t => t.assignee?.id === userId ? { ...t, assignee: undefined } : t));
    addLogEntry('Delete Staff', `Deleted staff member "${userName}"`);
  };

  const handleReorderUsers = (reorderedUsers: User[]) => {
    if (JSON.stringify(reorderedUsers) !== JSON.stringify(users)) {
        addToHistory();
        setUsers(reorderedUsers);
    }
  };

  // Project Management
  const handleUpdateProjectData = (updatedProject: Project) => {
    addToHistory();
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
    addLogEntry('Update Program', `Updated program "${updatedProject.name}"`);
  };

  // Column Handler
  const handleAddColumn = (columnName: string) => {
    if (columnName && !customColumns.includes(columnName)) {
      setCustomColumns(prev => [...prev, columnName]);
      addLogEntry('Add Column', `Added custom column "${columnName}"`);
    }
  };

  const handleDeleteColumn = (columnName: string) => {
    if (confirm(`Delete column "${columnName}"? Data in this column for all projects will be lost.`)) {
        setCustomColumns(prev => prev.filter(c => c !== columnName));
        setTasks(prev => prev.map(t => {
            if (t.customValues && t.customValues[columnName]) {
                const newVals = { ...t.customValues };
                delete newVals[columnName];
                return { ...t, customValues: newVals };
            }
            return t;
        }));
        addLogEntry('Delete Column', `Deleted custom column "${columnName}"`);
    }
  };

  // Bulk Import
  const handleImportData = (newProjects: Project[], newTasks: Task[], newCustomCols: string[], newUsers: User[], newGroups: ProjectGroup[]) => {
    addToHistory();
    
    // Merge Groups - simple merge, assuming unique import logic generated unique IDs
    const mergedGroups = [...groups];
    newGroups.forEach(ng => {
      // Check if ID collision is possible? We used unique IDs in import.
      mergedGroups.push(ng);
    });

    // Assign imported projects to their respective new groups (already handled in import logic),
    // but we need to ensure they are added to state.
    
    // Merge Projects
    const mergedProjects = [...projects];
    newProjects.forEach(np => {
      mergedProjects.push(np);
    });

    // Merge Tasks
    const mergedTasks = [...tasks];
    newTasks.forEach(nt => {
      mergedTasks.push(nt);
    });
    
    // Merge Users
    const mergedUsers = [...users];
    newUsers.forEach(nu => {
      if (!mergedUsers.find(u => u.id === nu.id)) {
        mergedUsers.push(nu);
      }
    });

    const filteredNewCols = newCustomCols.filter(c => c !== '3DP SN');
    const mergedCols = Array.from(new Set([...customColumns, ...filteredNewCols]));

    setGroups(mergedGroups);
    setProjects(mergedProjects);
    setTasks(mergedTasks);
    setUsers(mergedUsers);
    setCustomColumns(mergedCols);
    
    addLogEntry('Import', `Imported ${newGroups.length} new workspaces`);
  };

  // --- Filtering Logic for Tabs ---
  const getFilteredData = () => {
    const query = searchQuery.toLowerCase();
    
    // 1. Filter by Active Group
    let visibleProjects = projects;
    if (activeGroupId !== 'summary') {
        visibleProjects = projects.filter(p => p.groupId === activeGroupId);
    }

    // 2. Filter by Search
    const filteredProjects = visibleProjects.filter(p => 
      p.name.toLowerCase().includes(query) || 
      p.description.toLowerCase().includes(query) ||
      p.code.toLowerCase().includes(query)
    );

    const filteredTasks = tasks.filter(t => {
      // Must belong to a visible project
      const project = visibleProjects.find(p => p.id === t.projectId);
      if (!project) return false;

      return (
        t.title.toLowerCase().includes(query) || 
        (t.description && t.description.toLowerCase().includes(query)) ||
        project.code.toLowerCase().includes(query)
      );
    });

    const filteredUsers = users.filter(u => 
      u.name.toLowerCase().includes(query) || 
      u.email.toLowerCase().includes(query) ||
      u.role.toLowerCase().includes(query)
    );

    return { filteredProjects, filteredTasks, filteredUsers };
  };

  const { filteredProjects, filteredTasks, filteredUsers } = getFilteredData();

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard':
        return <DashboardView projects={filteredProjects} tasks={filteredTasks} lang={lang} />;
      case 'projects_spreadsheet':
        return (
          <ProjectsSpreadsheet 
            projects={filteredProjects}
            tasks={filteredTasks}
            users={users}
            lang={lang}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onSaveTask={handleSaveTask}
            onUpdateProject={handleUpdateProjectData}
            customColumns={customColumns}
            onAddColumn={handleAddColumn}
            onDeleteColumn={handleDeleteColumn}
            changeLog={changeLog}
            onImportData={handleImportData}
            onAddProjectEntry={handleCreateNewProjectEntry}
          />
        );
      case 'gantt':
        return (
          <GanttView 
            projects={filteredProjects} 
            tasks={filteredTasks} 
            users={users}
            lang={lang} 
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onReorderTasks={handleReorderTasks}
            onSaveTask={handleSaveTask}
            onUpdateProject={handleUpdateProjectData}
            customColumns={customColumns}
            onAddProjectEntry={handleCreateNewProjectEntry}
          />
        );
      case 'calendar':
        return (
          <CalendarView 
            projects={filteredProjects} 
            tasks={filteredTasks} 
            users={users}
            lang={lang} 
            onSaveTask={handleSaveTask} 
            onDeleteTask={handleDeleteTask} 
            onUpdateProject={handleUpdateProjectData}
          />
        );
      case 'staff':
        return (
          <StaffView 
            users={filteredUsers} 
            tasks={tasks}
            lang={lang} 
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            onReorderUsers={handleReorderUsers}
          />
        );
      default:
        return <DashboardView projects={filteredProjects} tasks={filteredTasks} lang={lang} />;
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 font-sans overflow-hidden">
      <Sidebar 
        currentView={currentView} 
        onViewChange={setCurrentView} 
        lang={lang}
        onToggleLang={toggleLanguage}
      />
      
      <main className="flex-1 overflow-hidden flex flex-col relative">
        {/* Workspace Tabs - Top Level */}
        <div className="flex h-12 border-b border-slate-200 bg-slate-100 shrink-0">
          <div className="flex-1 flex items-end overflow-x-auto px-4 gap-1 pt-2 no-scrollbar">
            {/* Summary Tab */}
            <div 
              onClick={() => setActiveGroupId('summary')}
              className={`
                cursor-pointer px-4 py-2 rounded-t-lg text-sm font-medium transition-all flex items-center gap-2 select-none border-b-0 whitespace-nowrap shrink-0
                ${activeGroupId === 'summary' 
                  ? 'bg-white text-blue-600 border-t-2 border-x border-blue-500 shadow-sm relative top-[1px] z-10' 
                  : 'text-slate-600 hover:bg-slate-200/50 border-t-2 border-transparent'}
              `}
            >
              <Layers className="w-4 h-4" />
              <span>{lang === 'en' ? 'Summary' : '总览'}</span>
            </div>

            {/* Dynamic Groups */}
            {groups.map(group => (
              <div 
                key={group.id}
                className={`
                  group relative cursor-pointer px-4 py-2 rounded-t-lg text-sm font-medium transition-all flex items-center gap-2 select-none min-w-[100px] max-w-[180px] justify-between border-b-0 whitespace-nowrap shrink-0
                  ${activeGroupId === group.id 
                    ? 'bg-white text-blue-600 border-t-2 border-x border-blue-500 shadow-sm relative top-[1px] z-10' 
                    : 'text-slate-600 hover:bg-slate-200/50 border-t-2 border-transparent'}
                `}
                onClick={() => setActiveGroupId(group.id)}
                onDoubleClick={(e) => { e.stopPropagation(); handleEditGroupClick(group.id, group.name); }}
              >
                <span className="truncate">{group.name}</span>
                
                {/* Actions - visible on hover or active - Pen Removed per request */}
                <div className={`flex items-center gap-1 ml-2 z-20 relative ${activeGroupId === group.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteGroupClick(group.id, group.name);
                    }}
                    className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded transition-colors"
                    title="Delete"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}

            {/* Add Button */}
            <button
              onClick={handleAddGroupClick}
              className="ml-2 p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors mb-1 shrink-0"
              title="Add Workspace"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {/* Right Actions - Fixed position, no scroll */}
          <div className="flex items-center px-4 border-l border-slate-200 bg-slate-100 shrink-0 gap-2 z-20 shadow-[-5px_0_10px_-5px_rgba(0,0,0,0.1)]">
             <button 
               onClick={handleBackup}
               className="flex items-center px-2 py-1 rounded text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200 transition-colors"
               title="Backup Data"
             >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                <span className="hidden xl:inline">Backup</span>
             </button>

             <button 
               onClick={handleRestoreClick}
               className="flex items-center px-2 py-1 rounded text-xs font-medium text-slate-500 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200 transition-colors"
               title="Restore Data"
             >
                <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
                <span className="hidden xl:inline">Restore</span>
             </button>
             <input type="file" ref={backupInputRef} className="hidden" accept=".json" onChange={handleRestoreFile} />

             <div className="h-4 w-px bg-slate-300 mx-1"></div>

             <button 
               onClick={() => setResetWizardOpen(true)}
               className="flex items-center px-2 py-1 rounded text-xs font-medium text-red-500 hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 transition-colors"
               title="Reset Data"
             >
                <Trash className="w-3.5 h-3.5 mr-1.5" />
                <span className="hidden lg:inline">Reset</span>
             </button>
             
              <div className="h-4 w-px bg-slate-300 mx-1"></div>

             <button 
               onClick={handleUndo} 
               disabled={history.length === 0}
               className={`flex items-center px-2 py-1 rounded text-xs font-medium transition-colors border ${
                 history.length === 0 
                   ? 'text-slate-300 border-transparent cursor-not-allowed' 
                   : 'text-slate-600 border-slate-200 hover:bg-white hover:text-slate-900 hover:border-slate-300 shadow-sm'
               }`}
               title={t(lang, 'undo')}
             >
               <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
               <span className="hidden xl:inline">{t(lang, 'undo')}</span>
               {history.length > 0 && <span className="ml-1 text-[10px] bg-slate-200 px-1 rounded-full text-slate-600">{history.length}</span>}
             </button>
          </div>
        </div>

        {/* Action Header - Search Only Now */}
        <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-8 shrink-0">
          <div className="flex items-center text-slate-400 focus-within:text-slate-600 w-full">
             <div className="relative w-full max-w-md">
               <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 absolute left-3 top-1/2 transform -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                 <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
               </svg>
               <input 
                 type="text" 
                 placeholder={t(lang, 'search')}
                 value={searchQuery}
                 onChange={(e) => setSearchQuery(e.target.value)}
                 className="pl-10 pr-4 py-2 bg-slate-50 border-none rounded-lg focus:ring-2 focus:ring-blue-100 focus:bg-white transition-all text-sm w-full outline-none"
               />
             </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-8">
           {renderContent()}
        </div>
      </main>
      
      {/* Workspace Dialogs */}
      <WorkspaceModal 
        isOpen={workspaceModal.isOpen}
        onClose={() => setWorkspaceModal(prev => ({ ...prev, isOpen: false }))}
        onSave={onWorkspaceModalSave}
        initialValue={workspaceModal.initialValue}
        title={workspaceModal.mode === 'create' ? (lang === 'zh' ? '新建工作区' : 'New Workspace') : (lang === 'zh' ? '重命名工作区' : 'Rename Workspace')}
        saveLabel={lang === 'zh' ? '保存' : 'Save'}
      />
      
      <DeleteConfirmDialog 
        isOpen={deleteConfirm.isOpen}
        onClose={() => setDeleteConfirm(prev => ({ ...prev, isOpen: false }))}
        onConfirm={onDeleteConfirmAction}
        groupName={deleteConfirm.groupName || 'Workspace'}
        title={lang === 'zh' ? '删除工作区?' : 'Delete Workspace?'}
      />

      <ResetWizard 
        isOpen={resetWizardOpen}
        onClose={() => setResetWizardOpen(false)}
        onConfirm={handleWizardReset}
      />
    </div>
  );
}

export default App;
