import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Project, Task, Status, Language, Priority, Importance, User, TaskStage } from '../types';
import { 
  addDays, differenceInDays, format, startOfWeek, endOfWeek, isSameDay, 
  startOfMonth, endOfMonth, isSameMonth, addWeeks, addMonths, 
  differenceInCalendarWeeks, differenceInCalendarMonths, getDaysInMonth, startOfYear, isToday,
  max, min
} from '../constants';
import { t } from '../translations';
import { Trash2, GripVertical, ChevronLeft, ChevronRight, Flag, Filter, X, Plus, Columns, ArrowUpDown } from 'lucide-react';
import { USERS } from '../constants';
import TaskDetailModal from './TaskDetailModal';

interface GanttViewProps {
  projects: Project[];
  tasks: Task[];
  users: User[];
  lang: Language;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onReorderTasks: (reorderedTasks: Task[]) => void;
  onSaveTask: (task: Task) => void;
  onUpdateProject: (project: Project) => void;
  customColumns?: string[];
  onAddProjectEntry?: () => Task;
}

type GanttScale = 'Day' | 'Week' | 'Month';

interface FilterState {
  status: Status[];
  priority: Priority[];
  importance: Importance[];
  dri: string[]; // User IDs
  field: string[]; // Project Fields
}

const ROW_HEIGHT = 40; // Fixed row height for virtualization

export const GanttView: React.FC<GanttViewProps> = ({ projects, tasks, users, lang, onUpdateTask, onDeleteTask, onReorderTasks, onSaveTask, onUpdateProject, customColumns = [], onAddProjectEntry }) => {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  // Track if we are creating a new item
  const isCreatingRef = useRef(false);

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  
  // 2. Default to 'Week' view
  const [viewMode, setViewMode] = useState<GanttScale>('Week');

  // Sorting State
  const [sortField, setSortField] = useState<string>('startDate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Filter State
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState<FilterState>({
    status: [],
    priority: [],
    importance: [],
    dri: [],
    field: []
  });

  // Column Visibility State
  const [isColumnSelectorOpen, setIsColumnSelectorOpen] = useState(false);
  const columnSelectorRef = useRef<HTMLDivElement>(null);
  
  // Define available columns and their default visibility
  // Reduced widths for better space efficiency
  const columnDefs = useMemo(() => [
    { key: 'projectCode', label: t(lang, 'projectCode'), width: 80, isCustom: false },
    { key: 'dri', label: t(lang, 'dri'), width: 90, isCustom: false },
    { key: 'status', label: t(lang, 'status'), width: 90, isCustom: false },
    { key: 'phase', label: t(lang, 'phase'), width: 70, isCustom: false },
    { key: 'field', label: t(lang, 'field'), width: 90, isCustom: false },
    { key: 'customer', label: t(lang, 'customer'), width: 90, isCustom: false },
    ...customColumns.map(col => ({ key: col, label: col, width: 90, isCustom: true })),
    { key: 'startDate', label: t(lang, 'startDate'), width: 80, isCustom: false },
    { key: 'endDate', label: t(lang, 'endDate'), width: 80, isCustom: false },
    { key: 'deadline', label: t(lang, 'dueDate'), width: 80, isCustom: false },
    { key: 'priority', label: t(lang, 'priority'), width: 70, isCustom: false },
    { key: 'importance', label: t(lang, 'importance'), width: 70, isCustom: false },
  ], [lang, customColumns]);

  // Default visible columns: #, Name, Code, DRI, Status
  const [visibleColumns, setVisibleColumns] = useState<string[]>([
    'projectCode', 'dri', 'status'
  ]);

  // Column Widths State
  const [colWidths, setColWidths] = useState<Record<string, number>>({});

  const toggleColumn = (key: string) => {
    setVisibleColumns(prev => 
      prev.includes(key) ? prev.filter(c => c !== key) : [...prev, key]
    );
  };

  // 1. Resize Sidebar State (Smaller default)
  const [sidebarWidth, setSidebarWidth] = useState(320); 
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  // Task Resize/Move State
  const [resizingTask, setResizingTask] = useState<{ id: string, stageId?: string, type: 'start' | 'end' | 'move', initialX: number, initialStart: Date, initialEnd: Date } | null>(null);
  
  // Refs for Sync Scroll and Virtualization
  const timelineRef = useRef<HTMLDivElement>(null); // Outer container right
  const leftHeaderRef = useRef<HTMLDivElement>(null); // Left Header Ref
  const leftBodyRef = useRef<HTMLDivElement>(null);
  const rightBodyRef = useRef<HTMLDivElement>(null);
  const rightHeaderRef = useRef<HTMLDivElement>(null);
  
  // Scroll sync locking refs
  const isSyncingLeft = useRef(false);
  const isSyncingRight = useRef(false);
  
  const [isDraggingTimeline, setIsDraggingTimeline] = useState(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  // Measure container height for virtualization
  useEffect(() => {
    if (leftBodyRef.current) {
      setContainerHeight(leftBodyRef.current.clientHeight);
    }
    const handleResize = () => {
      if (leftBodyRef.current) {
        setContainerHeight(leftBodyRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Handle Click Outside for Dropdowns
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
            setIsFilterOpen(false);
        }
        if (columnSelectorRef.current && !columnSelectorRef.current.contains(event.target as Node)) {
            setIsColumnSelectorOpen(false);
        }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
        document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Helper
  const getProject = (id: string) => projects.find(p => p.id === id);

  // Helper for Colors
  const getTaskColor = (task: Task) => {
    switch (task.importance) {
      case Importance.HIGH: return '#f97316'; // orange-500
      case Importance.MEDIUM: return '#3b82f6'; // blue-500
      case Importance.LOW: return '#94a3b8'; // slate-400
      default: return '#cbd5e1';
    }
  };

  // Sorting Logic
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const getSortValue = (task: Task, field: string) => {
    const program = getProject(task.projectId);
    if (customColumns.includes(field)) return (task.customValues?.[field] || '').toLowerCase();
    
    switch (field) {
      case 'projectCode': return (program?.code || '').toLowerCase();
      case 'field': return (program?.field || '').toLowerCase();
      case 'customer': return (program?.customer || '').toLowerCase();
      case 'dri': return (task.assignee?.name || '').toLowerCase();
      case 'phase': return (task.phase || '').toLowerCase();
      case 'title': return task.title.toLowerCase();
      case 'status': return task.status; 
      case 'priority': return task.priority; 
      case 'importance': return task.importance;
      case 'startDate': return task.startDate.getTime();
      case 'endDate': return task.endDate ? task.endDate.getTime() : 0;
      case 'deadline': return task.deadline ? task.deadline.getTime() : 0;
      default: return '';
    }
  };

  // 3. Filter & Sort Logic
  const filteredAndSortedTasks = useMemo(() => {
    const filtered = tasks.filter(t => {
      const project = getProject(t.projectId);
      const matchesStatus = filters.status.length === 0 || filters.status.includes(t.status);
      const matchesPriority = filters.priority.length === 0 || filters.priority.includes(t.priority);
      const matchesImportance = filters.importance.length === 0 || filters.importance.includes(t.importance);
      const matchesDri = filters.dri.length === 0 || (t.assignee && filters.dri.includes(t.assignee.id));
      const matchesField = filters.field.length === 0 || (project && filters.field.includes(project.field));
      
      return matchesStatus && matchesPriority && matchesImportance && matchesDri && matchesField;
    });

    return filtered.sort((a, b) => {
        const aValue = getSortValue(a, sortField);
        const bValue = getSortValue(b, sortField);
        
        if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });
  }, [tasks, filters, projects, sortField, sortDirection]);

  // Virtualization Calculations
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const endIndex = Math.min(filteredAndSortedTasks.length, startIndex + Math.ceil(containerHeight / ROW_HEIGHT) + 4);
  const visibleTasks = filteredAndSortedTasks.slice(startIndex, endIndex);
  const paddingTop = startIndex * ROW_HEIGHT;

  const activeFilterCount = 
    filters.status.length + 
    filters.priority.length + 
    filters.importance.length + 
    filters.dri.length + 
    filters.field.length;

  const toggleFilter = <K extends keyof FilterState>(category: K, value: FilterState[K][number]) => {
    setFilters(prev => {
      const current = prev[category] as any[];
      const exists = current.includes(value);
      const updated = exists ? current.filter(v => v !== value) : [...current, value];
      return { ...prev, [category]: updated };
    });
  };

  const handleAddProject = () => {
    if (onAddProjectEntry) {
        const newTask = onAddProjectEntry();
        setSelectedTask(newTask);
        isCreatingRef.current = true;
    }
  };

  const handleModalSave = (task: Task) => {
    onSaveTask(task);
    isCreatingRef.current = false;
  };

  const handleModalClose = () => {
    if (isCreatingRef.current && selectedTask) {
        onDeleteTask(selectedTask.id);
    }
    isCreatingRef.current = false;
    setSelectedTask(null);
  };

  // --- Configuration based on ViewMode ---
  const cellWidth = useMemo(() => {
    switch (viewMode) {
      case 'Day': return 40;
      case 'Week': return 60;
      case 'Month': return 100;
      default: return 40;
    }
  }, [viewMode]);

  // --- Date Calculations ---
  const { startDate, totalDays, endDate } = useMemo(() => {
    const today = new Date();
    
    // Default range if no tasks
    if (tasks.length === 0) {
        const start = addDays(startOfMonth(today), -15);
        const end = addDays(endOfMonth(today), 15);
        return { startDate: start, endDate: end, totalDays: differenceInDays(end, start) + 1 };
    }

    // Find min and max from ALL tasks
    let minDate = today;
    let maxDate = today;

    tasks.forEach(t => {
        if (t.startDate < minDate) minDate = t.startDate;
        
        let effectiveEnd = t.endDate || t.startDate;
        // Logic: If "In Progress", extend view to include "Today" if task ends before today
        if (t.status === Status.IN_PROGRESS && effectiveEnd < today) {
             effectiveEnd = today;
        }

        if (effectiveEnd > maxDate) maxDate = effectiveEnd;
        else if (t.startDate > maxDate) maxDate = t.startDate;
        
        if (t.deadline && t.deadline > maxDate) maxDate = t.deadline;
        
        if (t.stages) {
            t.stages.forEach(s => {
                if (s.startDate < minDate) minDate = s.startDate;
                if (s.endDate > maxDate) maxDate = s.endDate;
            });
        }
    });

    // Add buffer
    let start = addDays(minDate, -7);
    let end = addDays(maxDate, 30);

    // Adjust for view mode alignment
    if (viewMode === 'Week') start = startOfWeek(start);
    if (viewMode === 'Month') start = startOfMonth(start);

    // Safety clamp
    if (differenceInDays(end, start) > 730) {
       end = addDays(start, 730);
    }

    const days = differenceInDays(end, start) + 1;
    return { startDate: start, endDate: end, totalDays: days };
  }, [tasks, viewMode]);

  const periods = useMemo(() => {
    const p = [];
    if (viewMode === 'Day') {
       for (let i = 0; i < totalDays; i++) {
         p.push(addDays(startDate, i));
       }
    } else if (viewMode === 'Week') {
       let current = startDate;
       while (current <= endDate) {
         p.push(current);
         current = addWeeks(current, 1);
       }
    } else { // Month
       let current = startDate;
       while (current <= endDate) {
         p.push(current);
         current = addMonths(current, 1);
       }
    }
    return p;
  }, [startDate, endDate, totalDays, viewMode]);

  const getX = (date: Date) => {
    if (viewMode === 'Day') {
      return differenceInDays(date, startDate) * cellWidth;
    } else if (viewMode === 'Week') {
      const weeks = differenceInCalendarWeeks(date, startDate, { weekStartsOn: 0 });
      const dayOfWeek = date.getDay();
      return (weeks * cellWidth) + ((dayOfWeek / 7) * cellWidth);
    } else {
      const months = differenceInCalendarMonths(date, startDate);
      const dayOfMonth = date.getDate() - 1;
      const daysInM = getDaysInMonth(date);
      return (months * cellWidth) + ((dayOfMonth / daysInM) * cellWidth);
    }
  };

  // Scroll "Today" into view
  useEffect(() => {
    const timer = setTimeout(() => {
        if (rightBodyRef.current) {
            const today = new Date();
            const x = getX(today);
            const containerWidth = rightBodyRef.current.clientWidth;
            const scrollPos = x - (containerWidth / 2) + (cellWidth / 2);
            rightBodyRef.current.scrollLeft = Math.max(0, scrollPos);
            if (rightHeaderRef.current) {
                rightHeaderRef.current.scrollLeft = Math.max(0, scrollPos);
            }
        }
    }, 100);
    return () => clearTimeout(timer);
  }, [viewMode, cellWidth, startDate]); 

  const headerBlocks = useMemo(() => {
    const blocks = [];
    if (periods.length === 0) return [];
    
    let currentBlockStart = periods[0];
    let count = 0;

    periods.forEach((date) => {
      let shouldBreak = false;
      if (viewMode === 'Day' || viewMode === 'Week') {
        shouldBreak = !isSameMonth(date, currentBlockStart);
      } else { // Month view, group by Year
        shouldBreak = date.getFullYear() !== currentBlockStart.getFullYear();
      }

      if (shouldBreak) {
        blocks.push({ date: currentBlockStart, count });
        currentBlockStart = date;
        count = 1;
      } else {
        count++;
      }
    });
    blocks.push({ date: currentBlockStart, count });
    return blocks;
  }, [periods, viewMode]);
  
  // 4. Sync Scrolls (Bi-directional Vertical)
  const handleLeftScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (isSyncingRight.current) return;
    isSyncingLeft.current = true;

    const top = e.currentTarget.scrollTop;
    const left = e.currentTarget.scrollLeft;
    
    setScrollTop(top);
    
    if (rightBodyRef.current) {
      rightBodyRef.current.scrollTop = top;
    }
    // Sync header horizontal scroll with body
    if (leftHeaderRef.current) {
        leftHeaderRef.current.scrollLeft = left;
    }
    
    setTimeout(() => { isSyncingLeft.current = false; }, 50);
  };

  const handleRightScroll = (e: React.UIEvent<HTMLDivElement>) => {
    // Horizontal Sync (Always)
    const left = e.currentTarget.scrollLeft;
    if (rightHeaderRef.current) {
      rightHeaderRef.current.scrollLeft = left;
    }

    // Vertical Sync
    if (isSyncingLeft.current) return;
    isSyncingRight.current = true;

    const top = e.currentTarget.scrollTop;
    setScrollTop(top);
    
    if (leftBodyRef.current) {
        leftBodyRef.current.scrollTop = top;
    }

    setTimeout(() => { isSyncingRight.current = false; }, 50);
  };

  const handleSidebarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizingSidebar(true);
  };

  useEffect(() => {
    if (!isResizingSidebar) return;
    const handleGlobalMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX - 256; 
      if (newWidth > 200 && newWidth < 800) {
        setSidebarWidth(newWidth);
      }
    };
    const handleGlobalMouseUp = () => {
      setIsResizingSidebar(false);
    };

    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isResizingSidebar]);

  const handleMouseDown = (e: React.MouseEvent, task: Task, type: 'start' | 'end' | 'move', stage?: TaskStage) => {
    e.stopPropagation();
    e.preventDefault();
    
    if (!stage && !task.endDate && type !== 'start') return; 

    setIsDraggingTimeline(true);
    setResizingTask({
      id: task.id,
      stageId: stage?.id,
      type,
      initialX: e.clientX,
      initialStart: stage ? stage.startDate : task.startDate,
      initialEnd: stage ? stage.endDate : (task.endDate || task.startDate)
    });
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!resizingTask) return;
    
    const deltaPixels = e.clientX - resizingTask.initialX;
    let daysShift = 0;
    
    if (viewMode === 'Day') {
        daysShift = deltaPixels / cellWidth;
    } else if (viewMode === 'Week') {
        daysShift = (deltaPixels / cellWidth) * 7;
    } else {
        daysShift = (deltaPixels / cellWidth) * 30.44; 
    }
    
    daysShift = Math.round(daysShift); 
    if (daysShift === 0) return;

    const task = tasks.find(t => t.id === resizingTask.id);
    if (!task) return;

    let newStart = resizingTask.initialStart;
    let newEnd = resizingTask.initialEnd;

    // Calculate new dates
    if (resizingTask.type === 'move') {
        newStart = addDays(resizingTask.initialStart, daysShift);
        newEnd = addDays(resizingTask.initialEnd, daysShift);
    } else if (resizingTask.type === 'start') {
        newStart = addDays(resizingTask.initialStart, daysShift);
        if (newStart >= newEnd) newStart = addDays(newEnd, -1); 
    } else if (resizingTask.type === 'end') {
        newEnd = addDays(resizingTask.initialEnd, daysShift);
        if (newEnd <= newStart) newEnd = addDays(newStart, 1);
    }

    if (resizingTask.stageId) {
        // Updating a substage
        const updatedStages = task.stages?.map(s => {
            if (s.id === resizingTask.stageId) {
                return { ...s, startDate: newStart, endDate: newEnd };
            }
            return s;
        });
        onUpdateTask({ ...task, stages: updatedStages });
    } else {
        // Updating the main task
        onUpdateTask({ ...task, startDate: newStart, endDate: newEnd });
    }
  };

  const handleMouseUp = () => {
    setResizingTask(null);
    setTimeout(() => setIsDraggingTimeline(false), 100);
  };

  useEffect(() => {
    if (resizingTask) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizingTask, tasks, cellWidth, viewMode]); 

  // Column Resize
  const handleColumnResizeStart = (e: React.MouseEvent, colKey: string) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.pageX;
    const startWidth = colWidths[colKey] || (colKey === 'title' ? 120 : columnDefs.find(c => c.key === colKey)?.width || 100);
    const onMouseMove = (moveEvent: MouseEvent) => {
       const newWidth = Math.max(50, startWidth + (moveEvent.pageX - startX));
       setColWidths(prev => ({ ...prev, [colKey]: newWidth }));
    };
    const onMouseUp = () => {
       document.removeEventListener('mousemove', onMouseMove);
       document.removeEventListener('mouseup', onMouseUp);
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };

  // Helper Renderers
  const getPriorityClass = (p: Priority) => {
    switch (p) {
      case Priority.HIGH: return 'text-orange-600 font-medium'; // Text only, no BG
      case Priority.MEDIUM: return 'text-blue-600 font-medium';
      case Priority.LOW: return 'text-slate-600 font-medium';
      default: return 'text-slate-600 font-medium';
    }
  };
  const getStatusClass = (s: Status) => {
     switch(s) {
        case Status.DONE: return 'text-green-700 bg-green-50';
        case Status.IN_PROGRESS: return 'text-blue-700 bg-blue-50';
        case Status.ON_HOLD: return 'text-orange-700 bg-orange-50';
        case Status.CANCELED: return 'text-slate-500 bg-slate-100';
        default: return 'text-slate-600 bg-slate-50';
     }
  };
  const getImportanceClass = (i: Importance) => {
      switch(i) {
          case Importance.HIGH: return 'text-orange-600 font-medium'; 
          case Importance.MEDIUM: return 'text-blue-600 font-medium';
          case Importance.LOW: return 'text-slate-600 font-medium';
          default: return 'text-slate-600 font-medium';
      }
  };

  const visibleColumnDefs = columnDefs.filter(col => visibleColumns.includes(col.key));
  
  // Calculate grid width dynamically based on column widths including the now resizable Title
  const titleWidth = colWidths['title'] || 120; // Reduced Default
  const indexWidth = 40;
  const spacerWidth = 40;
  const gridContentWidth = indexWidth + titleWidth + visibleColumnDefs.reduce((acc, col) => acc + (colWidths[col.key] || col.width), 0) + spacerWidth; 

  const timelineContentWidth = periods.length * cellWidth;

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden relative">
      {/* Top Bar */}
      <div className="flex-none bg-white border-b border-slate-200 p-3 flex items-center justify-between z-20 relative">
         <div className="flex items-center space-x-4">
            <h2 className="text-lg font-bold text-slate-800 flex items-center">
              {t(lang, 'gantt')}
            </h2>
            <div className="h-6 w-px bg-slate-200 mx-2"></div>
            
            <div className="flex bg-slate-100 p-1 rounded-lg">
               {(['Day', 'Week', 'Month'] as GanttScale[]).map(mode => (
                 <button
                   key={mode}
                   onClick={() => setViewMode(mode)}
                   className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                     viewMode === mode 
                       ? 'bg-white text-blue-600 shadow-sm' 
                       : 'text-slate-500 hover:text-slate-700'
                   }`}
                 >
                   {mode}
                 </button>
               ))}
            </div>

            {/* Filter Toggle */}
            <div className="relative" ref={filterRef}>
              <button 
                onClick={() => setIsFilterOpen(!isFilterOpen)}
                className={`flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors
                   ${isFilterOpen || activeFilterCount > 0 ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                <Filter className="w-3.5 h-3.5 mr-2" />
                Filter
                {activeFilterCount > 0 && <span className="ml-1.5 bg-blue-200 text-blue-800 text-[9px] px-1.5 rounded-full">{activeFilterCount}</span>}
              </button>
              {isFilterOpen && (
                <div className="absolute top-full mt-2 left-0 w-64 bg-white border border-slate-200 rounded-xl shadow-lg z-50 p-3 animate-in fade-in zoom-in-95 max-h-[80vh] overflow-y-auto">
                   <div className="flex justify-between items-center mb-3">
                      <span className="text-xs font-bold text-slate-800">Filters</span>
                      <button onClick={() => setIsFilterOpen(false)}><X className="w-3 h-3 text-slate-400" /></button>
                   </div>
                   <div className="mb-2"><div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Status</div><div className="space-y-1">{Object.values(Status).map(s => (<label key={s} className="flex items-center px-2 py-1 hover:bg-slate-50 rounded cursor-pointer"><input type="checkbox" checked={filters.status.includes(s)} onChange={() => toggleFilter('status', s)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3 w-3 mr-2"/><span className="text-xs text-slate-600">{s}</span></label>))}</div></div>
                   <div className="mb-2"><div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">DRI</div><div className="space-y-1">{users.map(u => (<label key={u.id} className="flex items-center px-2 py-1 hover:bg-slate-50 rounded cursor-pointer"><input type="checkbox" checked={filters.dri.includes(u.id)} onChange={() => toggleFilter('dri', u.id)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3 w-3 mr-2"/><span className="text-xs text-slate-600">{u.name}</span></label>))}</div></div>
                   {activeFilterCount > 0 && (<div className="pt-2 mt-2 border-t border-slate-100"><button onClick={() => setFilters({ status: [], priority: [], importance: [], dri: [], field: [] })} className="w-full text-xs text-center text-red-500 hover:text-red-700">Clear All Filters</button></div>)}
                </div>
              )}
            </div>

            {/* Column Selector */}
            <div className="relative ml-2" ref={columnSelectorRef}>
                <button 
                    onClick={() => setIsColumnSelectorOpen(!isColumnSelectorOpen)}
                    className={`flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors
                       ${isColumnSelectorOpen ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                    <Columns className="w-3.5 h-3.5 mr-2" />
                    Columns
                </button>
                {isColumnSelectorOpen && (
                    <div className="absolute top-full mt-2 left-0 w-48 bg-white border border-slate-200 rounded-xl shadow-lg z-50 p-2 animate-in fade-in zoom-in-95 max-h-60 overflow-y-auto">
                         <div className="text-xs font-bold text-slate-800 mb-2 px-2 pt-1">Visible Columns</div>
                         {columnDefs.map(col => (
                             <label key={col.key} className="flex items-center px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                                 <input type="checkbox" checked={visibleColumns.includes(col.key)} onChange={() => toggleColumn(col.key)} className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 mr-2"/><span className="text-xs text-slate-700">{col.label}</span>
                             </label>
                         ))}
                    </div>
                )}
            </div>
         </div>
         <button onClick={handleAddProject} className="flex items-center px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-sm"><Plus className="w-3.5 h-3.5 mr-1.5" />{t(lang, 'addProjectItem')}</button>
      </div>

      <div className="flex flex-1 overflow-hidden relative">
        
        {/* LEFT PANEL: Grid */}
        <div 
          className="flex-none border-r border-slate-200 bg-white flex flex-col z-10 shadow-[4px_0_15px_-3px_rgba(0,0,0,0.1)] transition-all ease-out duration-75"
          style={{ width: `${sidebarWidth}px` }}
        >
           {/* Header Left */}
           <div 
             ref={leftHeaderRef}
             className="flex-none h-[60px] bg-slate-50 border-b border-slate-200 flex items-end pb-2 text-[11px] font-bold text-slate-500 uppercase overflow-hidden"
           >
              <div style={{ width: gridContentWidth }} className="flex px-2"> 
                 <div className="w-10 text-center shrink-0">#</div>
                 
                 {/* Sortable Task Name Header - Now Resizable */}
                 <div 
                    className="px-2 shrink-0 cursor-pointer hover:bg-slate-100 flex items-center justify-between group transition-colors rounded relative select-none"
                    style={{ width: titleWidth }}
                    onClick={() => handleSort('title')}
                    title="Task Name"
                 >
                    <div className="flex items-center w-full overflow-hidden">
                        <span className="truncate">{t(lang, 'taskName')}</span>
                        <ArrowUpDown className={`w-3 h-3 ml-1 shrink-0 transition-opacity ${sortField === 'title' ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                    </div>
                    {/* Improved Obvious Column Resizer */}
                    <div 
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize z-20 flex justify-end group/resizer"
                        onMouseDown={(e) => handleColumnResizeStart(e, 'title')} 
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="w-[3px] h-full bg-slate-200 group-hover/resizer:bg-blue-500 transition-colors rounded-full"></div>
                    </div>
                 </div>

                 {visibleColumnDefs.map(col => (
                    <div 
                        key={col.key} 
                        className="px-2 shrink-0 truncate relative group flex items-end justify-between cursor-pointer hover:bg-slate-100 transition-colors rounded select-none" 
                        style={{ width: colWidths[col.key] || col.width }} 
                        title={col.label}
                        onClick={() => handleSort(col.key)}
                    >
                       <div className="flex items-center w-full overflow-hidden">
                           <span className="truncate">{col.label}</span>
                           <ArrowUpDown className={`w-3 h-3 ml-1 shrink-0 transition-opacity ${sortField === col.key ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                       </div>
                       {/* Improved Obvious Column Resizer */}
                       <div 
                           className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize z-20 flex justify-end group/resizer"
                           onMouseDown={(e) => handleColumnResizeStart(e, col.key)} 
                           onClick={e => e.stopPropagation()}
                       >
                           <div className="w-[3px] h-full bg-slate-200 group-hover/resizer:bg-blue-500 transition-colors rounded-full"></div>
                       </div>
                    </div>
                 ))}
                 <div className="w-10 shrink-0"></div> 
              </div>
           </div>
           
           {/* Body Left */}
           <div 
             ref={leftBodyRef}
             onScroll={handleLeftScroll}
             className="flex-1 overflow-y-auto overflow-x-auto custom-scrollbar"
           > 
             <div style={{ height: filteredAndSortedTasks.length * ROW_HEIGHT, width: gridContentWidth }} className="relative">
               <div style={{ transform: `translateY(${paddingTop}px)` }}>
                 {visibleTasks.map((task, idx) => {
                   const project = getProject(task.projectId);
                   const actualIdx = startIndex + idx;
                   return (
                     <div 
                        key={task.id} 
                        className="border-b border-slate-100 flex items-center text-xs text-slate-700 hover:bg-slate-50 transition-colors group box-border"
                        style={{ height: ROW_HEIGHT }}
                        onDoubleClick={() => setSelectedTask(task)}
                     >
                        <div className="w-10 text-center text-slate-400 flex justify-center shrink-0">
                           <span className="text-[10px]">{actualIdx + 1}</span>
                        </div>
                        {/* Resizable Title Cell */}
                        <div className="px-2 shrink-0" style={{ width: titleWidth }}>
                           <input type="text" value={task.title} onChange={(e) => onUpdateTask({ ...task, title: e.target.value })} className="w-full bg-transparent border-none focus:ring-0 p-0 text-xs font-semibold text-blue-600 hover:underline cursor-text truncate"/>
                        </div>
                        {visibleColumnDefs.map(col => {
                            const widthStyle = { width: colWidths[col.key] || col.width };
                            const commonInputClass = "w-full bg-transparent border-none focus:ring-0 p-0 text-xs text-slate-600 cursor-text placeholder-slate-300";
                            
                            if (col.isCustom) {
                                return (<div key={col.key} className="px-2 shrink-0" style={widthStyle}><input type="text" value={task.customValues?.[col.key] || ''} onChange={(e) => onUpdateTask({ ...task, customValues: { ...task.customValues, [col.key]: e.target.value } })} className={commonInputClass} placeholder="-"/></div>);
                            }
                            // Specific Renderers
                            if (col.key === 'projectCode') return <div key={col.key} className="px-2 shrink-0 font-mono text-[10px]" style={widthStyle}>{project?.code || '-'}</div>;
                            
                            if (col.key === 'dri') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                        <select
                                            value={task.assignee?.id || ''}
                                            onChange={(e) => {
                                                 const user = users.find(u => u.id === e.target.value);
                                                 onUpdateTask({ ...task, assignee: user });
                                            }}
                                            className={commonInputClass}
                                        >
                                            <option value="">-</option>
                                            {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                                        </select>
                                    </div>
                                )
                            }
                            if (col.key === 'field') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                         <input
                                            type="text"
                                            value={project?.field || ''}
                                            onChange={(e) => project && onUpdateProject({ ...project, field: e.target.value })}
                                            className={commonInputClass}
                                            placeholder="-"
                                         />
                                    </div>
                                )
                            }
                            if (col.key === 'customer') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                         <input
                                            type="text"
                                            value={project?.customer || ''}
                                            onChange={(e) => project && onUpdateProject({ ...project, customer: e.target.value })}
                                            className={commonInputClass}
                                            placeholder="-"
                                         />
                                    </div>
                                )
                            }
                            if (col.key === 'phase') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                        <input type="text" value={task.phase || ''} onChange={(e) => onUpdateTask({...task, phase: e.target.value})} className={commonInputClass} placeholder="-"/>
                                    </div>
                                )
                            }

                            if (col.key === 'startDate') return <div key={col.key} className="px-2 shrink-0" style={widthStyle}><input type="date" value={format(task.startDate, 'yyyy-MM-dd')} onChange={(e) => onUpdateTask({...task, startDate: new Date(e.target.value)})} className="bg-transparent w-full text-[10px] font-mono"/></div>;
                            
                            if (col.key === 'endDate') return <div key={col.key} className="px-2 shrink-0" style={widthStyle}><input type="date" value={task.endDate ? format(task.endDate, 'yyyy-MM-dd') : ''} onChange={(e) => onUpdateTask({...task, endDate: new Date(e.target.value)})} className="bg-transparent w-full text-[10px] font-mono"/></div>;
                            
                            if (col.key === 'deadline') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                        <input
                                            type="date"
                                            value={task.deadline ? format(task.deadline, 'yyyy-MM-dd') : ''}
                                            onChange={(e) => onUpdateTask({...task, deadline: e.target.value ? new Date(e.target.value) : undefined})}
                                            className="bg-transparent w-full text-[10px] font-mono"
                                        />
                                    </div>
                                )
                            }

                            if (col.key === 'status') return <div key={col.key} className="px-2 shrink-0" style={widthStyle}><select value={task.status} onChange={(e) => onUpdateTask({...task, status: e.target.value as Status})} className={`w-full text-[10px] py-0.5 px-1 rounded ${getStatusClass(task.status)}`}>{Object.values(Status).map(s=><option key={s} value={s}>{s}</option>)}</select></div>;
                            
                            if (col.key === 'priority') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                         <select
                                            value={task.priority}
                                            onChange={(e) => onUpdateTask({...task, priority: e.target.value as Priority})}
                                            className={`w-full text-[10px] py-0.5 px-1 rounded bg-transparent appearance-none ${getPriorityClass(task.priority)}`}
                                         >
                                            {Object.values(Priority).map(p => <option key={p} value={p}>{p}</option>)}
                                         </select>
                                    </div>
                                )
                            }
                            if (col.key === 'importance') {
                                return (
                                    <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                         <select
                                            value={task.importance}
                                            onChange={(e) => onUpdateTask({...task, importance: e.target.value as Importance})}
                                            className={`w-full text-[10px] py-0.5 px-1 rounded bg-transparent appearance-none ${getImportanceClass(task.importance)}`}
                                         >
                                            {Object.values(Importance).map(i => <option key={i} value={i}>{i}</option>)}
                                         </select>
                                    </div>
                                )
                            }
                            
                            // Default generic input for others
                            return (
                                <div key={col.key} className="px-2 shrink-0" style={widthStyle}>
                                    <input type="text" value={(task as any)[col.key] || ''} onChange={(e) => onUpdateTask({...task, [col.key]: e.target.value})} className={commonInputClass} placeholder="-"/>
                                </div>
                            );
                        })}
                        <div className="w-10 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                           <button onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }} className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                     </div>
                   )
                 })}
               </div>
             </div>
           </div>
        </div>

        {/* Resizer Handle - Improved Visibility */}
        <div 
            className="w-4 bg-slate-100 border-l border-r border-slate-200 hover:bg-blue-50 cursor-col-resize z-30 transition-colors flex flex-col justify-center items-center group relative shadow-sm"
            onMouseDown={handleSidebarMouseDown}
        >
            <div className="h-8 w-1 bg-slate-300 rounded-full group-hover:bg-blue-400 transition-colors absolute"></div>
        </div>

        {/* RIGHT PANEL: Timeline */}
        <div className="flex-1 flex flex-col overflow-hidden bg-white relative">
           {/* ... Timeline content same as before ... */}
           {/* Header Right (Synced Horizontal Scroll) */}
           <div 
             ref={rightHeaderRef}
             className="flex-none h-[60px] bg-slate-50 border-b border-slate-200 overflow-hidden"
           >
              <div style={{ width: timelineContentWidth }} className="h-full relative">
                 {/* Year/Month Row */}
                 <div className="flex h-1/2 border-b border-slate-200 absolute top-0 left-0 right-0">
                    {headerBlocks.map((block, i) => (
                      <div 
                        key={i} 
                        className="border-r border-slate-200 px-2 flex items-center text-xs font-bold text-slate-500 uppercase tracking-wider bg-slate-50"
                        style={{ width: block.count * cellWidth }}
                      >
                         {viewMode === 'Day' ? format(block.date, 'MMMM yyyy') : 
                          viewMode === 'Week' ? format(block.date, 'MMMM yyyy') : 
                          format(block.date, 'yyyy')}
                      </div>
                    ))}
                 </div>
                 {/* Day/Week Row */}
                 <div className="flex h-1/2 absolute bottom-0 left-0 right-0">
                   {periods.map((date, i) => (
                     <div 
                       key={i} 
                       className={`border-r border-slate-100 flex items-center justify-center text-[10px] text-slate-400 
                         ${isToday(date) ? 'bg-blue-50 text-blue-600 font-bold' : ''}
                       `}
                       style={{ width: cellWidth }}
                     >
                       {viewMode === 'Day' ? format(date, 'd') : 
                        viewMode === 'Week' ? `W${format(date, 'w')}` : 
                        format(date, 'MMM')}
                     </div>
                   ))}
                 </div>
              </div>
           </div>

           {/* Body Right (Synced Vertical Scroll + Horizontal Scroll) */}
           <div 
             ref={rightBodyRef}
             onScroll={handleRightScroll}
             className="flex-1 overflow-auto custom-scrollbar relative"
           >
              <div style={{ width: timelineContentWidth, height: filteredAndSortedTasks.length * ROW_HEIGHT }} className="relative">
                 
                 {/* Background Grid Lines */}
                 <div className="absolute top-0 bottom-0 left-0 right-0 flex pointer-events-none z-0">
                    {periods.map((date, i) => (
                        <div 
                        key={i} 
                        className={`border-r border-slate-50 h-full flex-shrink-0 ${isToday(date) ? 'bg-blue-50/30 border-l-2 border-l-blue-400' : ''}`}
                        style={{ width: cellWidth }} 
                        />
                    ))}
                 </div>

                 {/* Task Bars Virtualized */}
                 <div style={{ transform: `translateY(${paddingTop}px)` }} className="relative z-10">
                    {visibleTasks.map((task, idx) => {
                        // Main Task Bar Props
                        let displayEndDate = task.endDate || task.startDate;
                        
                        // Auto-extend "In Progress" logic
                        if (task.status === Status.IN_PROGRESS) {
                            const today = new Date();
                            if (displayEndDate < today) {
                                displayEndDate = today;
                            }
                        }

                        const startX = getX(task.startDate);
                        const endX = getX(displayEndDate) + cellWidth;
                        const width = Math.max(endX - startX, 4);
                        const deadlineX = task.deadline ? getX(task.deadline) + (cellWidth / 2) : -1;
                        const barColor = getTaskColor(task);
                        const isLabelOutside = width < 120; // Threshold for moving text outside

                        return (
                            <div key={task.id} className="relative flex items-center group" style={{ height: ROW_HEIGHT }}>
                                {/* Bar */}
                                <div 
                                    className="absolute h-6 rounded-md shadow-sm border border-white/20 z-10 hover:brightness-110 transition-all cursor-move flex items-center px-2 overflow-hidden text-xs text-white whitespace-nowrap font-medium"
                                    style={{ 
                                        left: startX, 
                                        width: width, 
                                        backgroundColor: barColor,
                                        opacity: task.status === Status.DONE ? 0.6 : 1
                                    }}
                                    onMouseDown={(e) => handleMouseDown(e, task, 'move')}
                                    onDoubleClick={() => setSelectedTask(task)}
                                >
                                    {/* Main Task Drag Handles */}
                                    <div className="w-2 h-full absolute left-0 top-0 cursor-w-resize hover:bg-white/30 z-30" onMouseDown={(e) => handleMouseDown(e, task, 'start')}/>
                                    
                                    {/* Task Title on Chart (Only show if no stages, or as prefix, AND if wide enough) */}
                                    {!isLabelOutside && (!task.stages || task.stages.length === 0) && (
                                        <span className="truncate drop-shadow-md pr-2 relative z-20 pointer-events-none">{task.title}</span>
                                    )}

                                    {/* Stages */}
                                    {task.stages && task.stages.length > 0 && (
                                        <div className="absolute inset-0 flex bg-black/10">
                                            {task.stages.map(stage => {
                                                const sStart = getX(stage.startDate);
                                                const sEnd = getX(stage.endDate) + cellWidth;
                                                const sWidth = Math.max(sEnd - sStart, 2);
                                                const relLeft = sStart - startX;
                                                return (
                                                    <div 
                                                        key={stage.id} 
                                                        className="h-full border-r border-white/20 flex items-center px-1 overflow-hidden relative group/stage cursor-move" 
                                                        style={{ position: 'absolute', left: relLeft, width: sWidth, backgroundColor: stage.color || '#60a5fa' }} 
                                                        title={stage.name}
                                                        onMouseDown={(e) => handleMouseDown(e, task, 'move', stage)}
                                                    >
                                                        {/* Substage Resize Handles */}
                                                        <div className="w-1.5 h-full absolute left-0 top-0 cursor-w-resize hover:bg-white/50 z-40" 
                                                                onMouseDown={(e) => handleMouseDown(e, task, 'start', stage)}/>
                                                        
                                                        <span className="truncate text-[10px] font-semibold text-white drop-shadow-sm pointer-events-none relative z-20">{stage.name}</span>

                                                        <div className="w-1.5 h-full absolute right-0 top-0 cursor-e-resize hover:bg-white/50 z-40" 
                                                                onMouseDown={(e) => handleMouseDown(e, task, 'end', stage)}/>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    )}

                                    {/* Main Task Drag Handle Right */}
                                    <div className="w-2 h-full absolute right-0 top-0 cursor-e-resize hover:bg-white/30 z-30" onMouseDown={(e) => handleMouseDown(e, task, 'end')}/>
                                </div>

                                {/* Label Outside if Bar is Short */}
                                {isLabelOutside && (!task.stages || task.stages.length === 0) && (
                                     <div 
                                        className="absolute text-xs text-slate-900 font-bold whitespace-nowrap z-20 pointer-events-none select-none"
                                        style={{ left: startX + width + 8, top: '50%', transform: 'translateY(-50%)' }}
                                     >
                                        {task.title}
                                     </div>
                                )}

                                {/* Deadline */}
                                {deadlineX > 0 && (
                                    <div className="absolute top-0 bottom-0 w-px border-l-2 border-red-400 border-dashed z-0 pointer-events-none opacity-50" style={{ left: deadlineX }}>
                                        <Flag className="w-3 h-3 text-red-500 fill-red-500 absolute -top-1 -left-1.5" />
                                    </div>
                                )}
                            </div>
                        )
                    })}
                 </div>

              </div>
           </div>
        </div>

        <TaskDetailModal 
          isOpen={!!selectedTask}
          task={selectedTask}
          onClose={handleModalClose}
          onSave={handleModalSave}
          onDelete={onDeleteTask}
          onUpdateProject={onUpdateProject}
          projects={projects}
          lang={lang}
          users={users}
        />
    </div>
  );
};