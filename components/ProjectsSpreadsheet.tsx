import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Project, Task, Status, Priority, Language, User, Importance, ChangeLogEntry, ProjectGroup } from '../types';
import { t } from '../translations';
import { format, isValid, addDays, generateAvatar } from '../constants';
import { Plus, Edit2, Trash2, GripHorizontal, ArrowUpDown, X, Upload, Filter, ChevronDown, FileDown, FileSpreadsheet, Star } from 'lucide-react';
import TaskDetailModal from './TaskDetailModal';
import { ImportWizard, getAutoMapping } from './ImportWizard';
import { read, utils, writeFile } from 'xlsx';

interface ProjectsSpreadsheetProps {
  projects: Project[]; // The Programs
  tasks: Task[]; // The Projects
  users: User[];
  lang: Language;
  onUpdateTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onSaveTask: (task: Task) => void;
  onUpdateProject: (project: Project) => void;
  customColumns: string[];
  onAddColumn: (col: string) => void;
  onDeleteColumn?: (col: string) => void;
  changeLog: ChangeLogEntry[];
  onImportData: (projects: Project[], tasks: Task[], customCols: string[], newUsers: User[], newGroups: ProjectGroup[]) => void;
  onAddProjectEntry?: () => Task;
}

// Updated Standard Cols: Description moved before materials/costs
const STANDARD_COLS = ['dri', 'phase', 'field', 'customer', 'startDate', 'endDate', 'deadline', 'status', 'priority', 'importance', 'partCount', 'description', 'materials', 'estimatedCost', 'actualCost'];

const ProjectsSpreadsheet: React.FC<ProjectsSpreadsheetProps> = ({ 
  projects, 
  tasks, 
  users, 
  lang, 
  onUpdateTask, 
  onDeleteTask, 
  onSaveTask, 
  onUpdateProject,
  customColumns,
  onAddColumn,
  onDeleteColumn,
  changeLog,
  onImportData,
  onAddProjectEntry
}) => {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  
  // Track if we are currently creating a new task to handle cancellation
  const isCreatingRef = useRef(false);

  const [sortField, setSortField] = useState<string>('startDate');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  // Filter state
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  // Add Category State
  const [isAddingColumn, setIsAddingColumn] = useState(false);
  const [newColName, setNewColName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Import Wizard State
  const [importWizardOpen, setImportWizardOpen] = useState(false);
  const [pendingWorkbook, setPendingWorkbook] = useState<any | null>(null);
  const [fileHeaders, setFileHeaders] = useState<string[]>([]);

  // Column Ordering State
  const [columnOrder, setColumnOrder] = useState<string[]>(STANDARD_COLS);
  const [draggedColumn, setDraggedColumn] = useState<string | null>(null);

  // Column Widths State
  const [colWidths, setColWidths] = useState<Record<string, number>>({
    projectCode: 100,
    isStarred: 60,
    title: 250,
    phase: 100,
    partCount: 100,
    dri: 150,
    field: 150,
    customer: 150,
    materials: 200, 
    startDate: 150,
    endDate: 150,
    deadline: 150,
    status: 140,
    priority: 120,
    importance: 120,
    estimatedCost: 120,
    actualCost: 120,
    description: 250
  });

  // Sync custom columns into order if not present OR remove if deleted
  useEffect(() => {
    setColumnOrder(prev => {
      // 1. Identify which of the current 'prev' columns are valid (either standard or in current customColumns)
      const validColumns = prev.filter(col => 
          STANDARD_COLS.includes(col) || customColumns.includes(col)
      );
      
      // 2. Identify new custom columns that haven't been added to 'prev' yet
      const newCols = customColumns.filter(c => !prev.includes(c));

      // 3. Combine. Note: This preserves the order of existing columns
      return [...validColumns, ...newCols];
    });
  }, [customColumns]);

  const getProgram = (projectId: string) => projects.find(p => p.id === projectId);

  // Helper to get value for sorting
  const getSortValue = (task: Task, field: string) => {
    const program = getProgram(task.projectId);
    
    // Custom Columns
    if (customColumns.includes(field)) {
      return (task.customValues?.[field] || '').toLowerCase();
    }

    switch (field) {
      case 'projectCode': return (program?.code || '').toLowerCase();
      case 'isStarred': return task.isStarred ? 1 : 0;
      case 'field': return (program?.field || '').toLowerCase();
      case 'customer': return (program?.customer || '').toLowerCase();
      case 'dri': return (task.assignee?.name || '').toLowerCase();
      case 'phase': return (task.phase || '').toLowerCase();
      case 'partCount': return (task.parts?.length || 0);
      case 'title': return task.title.toLowerCase();
      case 'status': return task.status; 
      case 'priority': return task.priority; 
      case 'importance': return task.importance;
      case 'startDate': return task.startDate.getTime();
      case 'endDate': return task.endDate ? task.endDate.getTime() : 0;
      case 'deadline': return task.deadline ? task.deadline.getTime() : 0;
      case 'materials': return (task.parts || []).map(p => p.material).join(', ').toLowerCase();
      case 'estimatedCost': return task.estimatedCost || '';
      case 'actualCost': return task.actualCost || '';
      case 'description': return (task.description || '').toLowerCase();
      default: return '';
    }
  };

  // Filter & Sort Logic
  const filteredAndSortedTasks = useMemo(() => {
    let result = tasks.filter(task => {
        const program = getProgram(task.projectId);
        return Object.entries(filters).every(([key, value]) => {
            if (!value) return true;
            const val = (value as string).toLowerCase();
            
            if (key === 'title') return task.title.toLowerCase().includes(val);
            if (key === 'projectCode') return (program?.code || '').toLowerCase().includes(val);
            if (key === 'phase') return (task.phase || '').toLowerCase().includes(val);
            if (key === 'isStarred') return (task.isStarred ? '1' : '0') === val;

            // Map keys to task properties or custom values
            if (customColumns.includes(key)) {
                return (task.customValues?.[key] || '').toLowerCase().includes(val);
            }

            switch(key) {
                case 'field': return (program?.field || '').toLowerCase().includes(val);
                case 'customer': return (program?.customer || '').toLowerCase().includes(val);
                case 'dri': return (task.assignee?.name || '').toLowerCase().includes(val);
                case 'status': return task.status.toLowerCase().includes(val);
                case 'priority': return task.priority.toLowerCase().includes(val);
                case 'importance': return task.importance.toLowerCase().includes(val);
                case 'partCount': return (task.parts?.length || 0).toString().includes(val);
                case 'materials': return (task.parts || []).map(p => p.material).join(', ').toLowerCase().includes(val);
                case 'estimatedCost': return (task.estimatedCost || '').toLowerCase().includes(val);
                case 'actualCost': return (task.actualCost || '').toLowerCase().includes(val);
                case 'description': return (task.description || '').toLowerCase().includes(val);
                default: return true;
            }
        });
    });

    return result.sort((a, b) => {
        const aValue = getSortValue(a, sortField);
        const bValue = getSortValue(b, sortField);
        
        if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1;
        return 0;
    });
  }, [tasks, projects, filters, sortField, sortDirection, customColumns]);

  // Extract unique values for filters
  const getUniqueValues = (colKey: string) => {
      const values = new Set<string>();
      tasks.forEach(task => {
          const program = getProgram(task.projectId);
          let val = '';
          if (colKey === 'projectCode') val = program?.code || '';
          else if (colKey === 'phase') val = task.phase || '';
          else if (customColumns.includes(colKey)) val = task.customValues?.[colKey] || '';
          else {
              switch(colKey) {
                  case 'field': val = program?.field || ''; break;
                  case 'customer': val = program?.customer || ''; break;
                  case 'dri': val = task.assignee?.name || ''; break;
                  case 'status': val = task.status; break;
                  case 'priority': val = task.priority; break;
                  case 'importance': val = task.importance; break;
                  case 'materials': val = (task.parts || []).map(p => p.material).join(', '); break;
                  case 'isStarred': val = task.isStarred ? '1' : '0'; break;
              }
          }
          if (val) values.add(val);
      });
      return Array.from(values).sort();
  };


  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleAddCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newColName.trim()) {
      onAddColumn(newColName.trim());
      setNewColName('');
      setIsAddingColumn(false);
    }
  };

  const handleAddProjectClick = () => {
    if (onAddProjectEntry) {
        const newTask = onAddProjectEntry();
        setSelectedTask(newTask);
        isCreatingRef.current = true; // Mark as creating
    }
  };
  
  const handleModalSave = (task: Task) => {
      onSaveTask(task);
      isCreatingRef.current = false; // Successfully saved
  };

  const handleModalClose = () => {
      // If we were creating and closed without saving, delete the temp task
      if (isCreatingRef.current && selectedTask) {
          onDeleteTask(selectedTask.id);
      }
      isCreatingRef.current = false;
      setSelectedTask(null);
  };


  // --- XLSX Handler Functions ---

  // 1. Define the strictly ordered list for import/export
  // These keys map to the internal property names or special handlers
  const ORDERED_EXPORT_KEYS = [
    'projectCode',
    'started',
    'taskName',
    'dri',
    'phase',
    'field',
    'customer',
    'startDate',
    'endDate',
    'dueDate',
    'status',
    'priority',
    'importance',
    'partCount',
    'description',
    'materials',
    'estimatedCost',
    'actualCost'
  ];

  // Helper to get formatted data
  const getFlattenedData = () => {
    return tasks.map(task => { 
      const p = getProgram(task.projectId);
      const row: any = {
        'ID': task.id,
        // Map strictly to translations
        [t(lang, 'projectCode')]: p?.code || 'GEN-001',
        [t(lang, 'started')]: task.isStarred ? '1' : '',
        [t(lang, 'taskName')]: task.title,
        [t(lang, 'dri')]: task.assignee?.name || '', 
        [t(lang, 'phase')]: task.phase || '',
        [t(lang, 'field')]: p?.field || '',
        [t(lang, 'customer')]: p?.customer || '',
        [t(lang, 'startDate')]: format(task.startDate, 'yyyy-MM-dd'),
        [t(lang, 'endDate')]: task.endDate ? format(task.endDate, 'yyyy-MM-dd') : '',
        [t(lang, 'dueDate')]: task.deadline ? format(task.deadline, 'yyyy-MM-dd') : '',
        [t(lang, 'status')]: task.status,
        [t(lang, 'priority')]: task.priority,
        [t(lang, 'importance')]: task.importance,
        [t(lang, 'partCount')]: task.parts?.length || 0,
        [t(lang, 'materials')]: (task.parts || []).map(p => p.material).join(', '),
        [t(lang, 'estimatedCost')]: task.estimatedCost || '',
        [t(lang, 'actualCost')]: task.actualCost || '',
        [t(lang, 'description')]: task.description || '',
      };

      // Add custom columns
      customColumns.forEach(col => {
        row[col] = task.customValues?.[col] || '';
      });
      
      return row;
    });
  };

  const handleExportXLSX = () => {
    const wb = utils.book_new();

    // 1. Flattened Data Sheet
    const data = getFlattenedData();
    // Use XLSX options to enforce order if needed, but getFlattenedData creates objects. 
    // JSON_to_sheet usually respects object key order if provided as array of objects, 
    // but explicit header option is safer.
    
    // Construct header row from translations + custom
    const headers = [
        'ID',
        ...ORDERED_EXPORT_KEYS.map(k => t(lang, k as any)),
        ...customColumns
    ];

    const wsData = utils.json_to_sheet(data, { header: headers });
    utils.book_append_sheet(wb, wsData, "Data");

    // 2. Change Log Sheet
    const logsData = changeLog.map(log => ({
      Timestamp: format(log.timestamp, 'yyyy-MM-dd HH:mm:ss'),
      Action: log.action,
      Details: log.details,
      User: log.user || 'System'
    }));
    const wsLogs = utils.json_to_sheet(logsData);
    utils.book_append_sheet(wb, wsLogs, "Change Log");

    // Save File
    writeFile(wb, `Project_Summary_${format(new Date(), 'yyyy-MM-dd')}.xlsx`);
  };

  const handleDownloadTemplate = () => {
    const wb = utils.book_new();

    // Create Headers row including custom columns
    const headers: string[] = [];
    ORDERED_EXPORT_KEYS.forEach(key => {
        headers.push(t(lang, key as any));
    });
    customColumns.forEach(col => headers.push(col));

    // Create a complete example row
    const exampleRow: any = {};
    const setEx = (key: string, val: any) => {
        const label = t(lang, key as any);
        exampleRow[label] = val;
    };

    setEx('projectCode', 'D-105');
    setEx('started', '1');
    setEx('taskName', 'Main Control Board Design');
    setEx('dri', 'Alex Rivera');
    setEx('phase', 'DVT');
    setEx('field', 'Electronics');
    setEx('customer', 'Acme Corp');
    setEx('startDate', format(new Date(), 'yyyy-MM-dd'));
    setEx('endDate', format(addDays(new Date(), 14), 'yyyy-MM-dd'));
    setEx('dueDate', format(addDays(new Date(), 20), 'yyyy-MM-dd'));
    setEx('status', 'In Progress');
    setEx('priority', 'High');
    setEx('importance', 'Medium');
    setEx('partCount', '5');
    setEx('materials', 'FR4, Copper');
    setEx('estimatedCost', '1000');
    setEx('actualCost', '950');
    setEx('description', 'Initial schematic and layout phase.');
    
    // Add empty strings for custom columns so they appear in the row
    customColumns.forEach(col => {
        exampleRow[col] = '';
    });

    const wsData = utils.json_to_sheet([exampleRow], { header: headers });
    utils.book_append_sheet(wb, wsData, "Data");

    writeFile(wb, `Wei8aMinute_Import_Template.xlsx`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = read(bstr, { type: 'binary', cellDates: true });
        
        // Extract unique headers across all sheets to prepare for mapping
        const allHeaders = new Set<string>();
        wb.SheetNames.forEach(sheetName => {
            const ws = wb.Sheets[sheetName];
            const jsonData = utils.sheet_to_json(ws, { header: 1 }) as any[][];
            if (jsonData && jsonData.length > 0) {
                const headers = jsonData[0];
                headers.forEach((h: any) => {
                    if (h) allHeaders.add(String(h));
                });
            }
        });

        const headersArray = Array.from(allHeaders);
        const autoMapping = getAutoMapping(headersArray);
        
        // Check if all headers have a valid mapping (not IGNORE, unless it's a safe ignore like ID)
        // If there are unknown columns (mapped to IGNORE but not safe), we must show wizard
        const hasUnknownColumns = headersArray.some(h => {
            const mapped = autoMapping[h];
            const isSafeIgnore = ['id', '__rownum__'].includes(h.toLowerCase());
            return mapped === 'IGNORE' && !isSafeIgnore;
        });

        if (!hasUnknownColumns) {
            // Perfect match - process immediately using the auto mapping
            handleConfirmImport(autoMapping, wb);
        } else {
            // Imperfect match - show wizard
            setPendingWorkbook(wb);
            setFileHeaders(headersArray);
            setImportWizardOpen(true);
        }
        
      } catch (err) {
        console.error("Import Error: ", err);
        alert("Failed to parse the file.");
      } finally {
        if(fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  // Process data after user confirms mapping
  // Accepts explicit workbook to support direct calls from handleImportFile
  const handleConfirmImport = (mapping: Record<string, string>, workbook?: any) => {
    const wb = workbook || pendingWorkbook;
    if (!wb) return;

    try {
        const newProjectsMap = new Map<string, Project>();
        const newTasks: Task[] = [];
        const newCustomCols: string[] = [];
        const newUsersMap = new Map<string, User>(); 
        const newGroups: ProjectGroup[] = [];
        
        // Loop through all sheets
        wb.SheetNames.forEach((sheetName: string) => {
            const ws = wb.Sheets[sheetName];
            const rawData = utils.sheet_to_json(ws) as any[];
            
            if (rawData.length === 0) return; // Skip empty sheets

            // Create Group for this sheet
            const groupId = `g-${Date.now()}-${sheetName.replace(/[^a-zA-Z0-9]/g, '')}`;
            newGroups.push({ id: groupId, name: sheetName });

            rawData.forEach((row: any, index: number) => {
                // Get value helper using mapping
                const getVal = (targetField: string) => {
                    // Find header in row that maps to targetField
                    for (const header of Object.keys(row)) {
                        if (mapping[header] === targetField) {
                            return row[header];
                        }
                    }
                    return undefined;
                };

                // 1. Handle Program
                const pCode = getVal('projectCode') || `UNK-${index}`;
                const projectKey = `${sheetName}::${pCode}`;
                
                let projectId: string;

                if (newProjectsMap.has(projectKey)) {
                    projectId = newProjectsMap.get(projectKey)!.id;
                } else {
                    projectId = `p-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
                    const pName = `Program ${pCode}`;
                    
                    newProjectsMap.set(projectKey, {
                        id: projectId,
                        groupId: groupId,
                        code: pCode,
                        name: pName,
                        field: getVal('field') || 'General',
                        customer: getVal('customer') || '',
                        description: '',
                        startDate: new Date(),
                        endDate: new Date(),
                        status: 'Active',
                        color: '#3b82f6'
                    });
                }

                // 2. Handle Custom Columns
                const customValues: Record<string, string> = {};
                Object.keys(row).forEach(header => {
                    const mappedTarget = mapping[header];
                    
                    if (mappedTarget === 'NEW_CUSTOM') {
                        const val = row[header] !== undefined ? String(row[header]) : '';
                        customValues[header] = val;
                        if (!newCustomCols.includes(header)) newCustomCols.push(header);
                    }
                });

                // 3. Dates
                const parseDate = (val: any): Date => {
                    if (val instanceof Date) return val;
                    if (!val) return new Date();
                    const d = new Date(val);
                    return isValid(d) ? d : new Date();
                };

                // 4. Create User / DRI
                const driNameRaw = getVal('dri');
                let user: User | undefined = undefined;

                if (driNameRaw) {
                    const driName = String(driNameRaw).trim();
                    user = users.find(u => u.name.toLowerCase() === driName.toLowerCase());
                    if (!user) user = newUsersMap.get(driName);
                    if (!user) {
                        user = {
                            id: `u-imp-${Date.now()}-${index}`,
                            name: driName,
                            role: 'Staff',
                            email: '',
                            workId: `EMP-${Math.floor(Math.random() * 10000)}`,
                            avatarUrl: generateAvatar(driName)
                        };
                        newUsersMap.set(driName, user);
                    }
                }
                
                const startedVal = getVal('started');
                const isStarred = String(startedVal) === '1' || String(startedVal).toLowerCase() === 'true';

                // Status Mapping
                let rawStatus = getVal('status');
                let status = Status.ON_HOLD; // Default fallback
                if (rawStatus) {
                    const s = String(rawStatus).toLowerCase().trim();
                    if (s === 'in progress' || s === '進行中') status = Status.IN_PROGRESS;
                    else if (s === 'done' || s === 'completed' || s === '完成') status = Status.DONE;
                    else if (s === 'canceled' || s === 'cancelled' || s === '已取消') status = Status.CANCELED;
                    else if (s === 'on hold' || s === 'paused' || s === 'puased' || s === '暂停' || s === '暂停中') status = Status.ON_HOLD;
                    else if (Object.values(Status).includes(rawStatus)) status = rawStatus;
                }

                const task: Task = {
                    id: row['ID'] ? String(row['ID']) : `t-${Date.now()}-${Math.random().toString(36).substr(2,5)}`,
                    projectId: projectId,
                    title: getVal('taskName') || 'Untitled Project',
                    phase: getVal('phase'),
                    status: status,
                    priority: (Object.values(Priority).includes(getVal('priority')) ? getVal('priority') : Priority.MEDIUM) as Priority,
                    importance: (Object.values(Importance).includes(getVal('importance')) ? getVal('importance') : Importance.MEDIUM) as Importance,
                    startDate: parseDate(getVal('startDate')),
                    endDate: getVal('endDate') ? parseDate(getVal('endDate')) : undefined,
                    deadline: getVal('dueDate') ? parseDate(getVal('dueDate')) : undefined,
                    description: getVal('description'),
                    estimatedCost: getVal('estimatedCost'),
                    actualCost: getVal('actualCost'),
                    assignee: user,
                    progress: 0,
                    customValues,
                    isStarred,
                    parts: (() => {
                        const matStr = getVal('materials');
                        const countRaw = getVal('partCount');
                        if (!matStr && countRaw) {
                            const count = parseInt(countRaw);
                            if (!isNaN(count) && count > 0) {
                                return Array(count).fill(null).map((_, i) => ({
                                    id: `imp-gen-${Date.now()}-${index}-${i}`,
                                    name: `Part ${i+1}`,
                                    material: 'Unspecified',
                                    quantity: 1
                                }));
                            }
                        }
                        if (!matStr || typeof matStr !== 'string') return [];
                        return matStr.split(/[;,]+/).map((m: string, i: number) => ({
                            id: `imp-part-${Date.now()}-${index}-${i}`,
                            name: 'Imported Part',
                            material: m.trim(),
                            volume: '',
                            quantity: 1
                        })).filter((p: any) => p.material);
                    })()
                };

                newTasks.push(task);
            });
        });

        const newProjects = Array.from(newProjectsMap.values());
        const newUsers = Array.from(newUsersMap.values());
        
        onImportData(newProjects, newTasks, newCustomCols, newUsers, newGroups);
        alert(`Successfully imported ${newGroups.length} workspaces, ${newProjects.length} programs, ${newTasks.length} projects.`);

    } catch (err) {
        console.error("Import processing error", err);
        alert("Error processing file data.");
    }

    // Reset wizard state
    setImportWizardOpen(false);
    setPendingWorkbook(null);
    setFileHeaders([]);
  };

  // Import Trigger
  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  // Drag and Drop Handlers for Columns
  const handleDragStart = (e: React.DragEvent, col: string) => {
    setDraggedColumn(col);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, targetCol: string) => {
    e.preventDefault();
    if (!draggedColumn || draggedColumn === targetCol) return;

    const newOrder = [...columnOrder];
    const draggedIdx = newOrder.indexOf(draggedColumn);
    const targetIdx = newOrder.indexOf(targetCol);

    if (draggedIdx !== -1 && targetIdx !== -1) {
      newOrder.splice(draggedIdx, 1);
      newOrder.splice(targetIdx, 0, draggedColumn);
      setColumnOrder(newOrder);
    }
  };

  // Resize Handler
  const handleResizeStart = (e: React.MouseEvent, colKey: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    const startX = e.pageX;
    const startWidth = colWidths[colKey] || 150;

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

  const getColWidth = (key: string) => colWidths[key] || 150;

  const getTotalWidth = () => {
     let total = colWidths['title'] + colWidths['projectCode'] + colWidths['isStarred'] + 100; // Fixed + Actions
     columnOrder.forEach(col => {
       total += getColWidth(col);
     });
     return total;
  };

  const getColumnLabel = (key: string) => {
    switch (key) {
      case 'field': return t(lang, 'field');
      case 'customer': return t(lang, 'customer');
      case 'dri': return t(lang, 'dri');
      case 'startDate': return t(lang, 'startDate');
      case 'endDate': return t(lang, 'endDate');
      case 'deadline': return t(lang, 'dueDate');
      case 'status': return t(lang, 'status');
      case 'priority': return t(lang, 'priority');
      case 'importance': return t(lang, 'importance');
      case 'phase': return t(lang, 'phase');
      case 'materials': return t(lang, 'materials');
      case 'partCount': return t(lang, 'partCount');
      case 'estimatedCost': return t(lang, 'estimatedCost');
      case 'actualCost': return t(lang, 'actualCost');
      case 'description': return t(lang, 'description');
      default: return key;
    }
  };

  const renderCellContent = (task: Task, colKey: string) => {
    const program = getProgram(task.projectId);
    
    if (customColumns.includes(colKey)) {
      return (
        <input 
          type="text"
          className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all"
          placeholder="-"
          value={task.customValues?.[colKey] || ''}
          onClick={e => e.stopPropagation()}
          onChange={(e) => {
             const newValues = { ...task.customValues, [colKey]: e.target.value };
             onUpdateTask({ ...task, customValues: newValues });
          }}
        />
      );
    }

    switch (colKey) {
      case 'description':
        return (
            <input 
                type="text"
                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all"
                value={task.description || ''}
                onClick={e => e.stopPropagation()}
                onChange={(e) => onUpdateTask({ ...task, description: e.target.value })}
                placeholder="..."
            />
        );
      case 'estimatedCost':
        return (
            <input 
                type="text"
                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all text-right font-mono"
                value={task.estimatedCost || ''}
                onClick={e => e.stopPropagation()}
                onChange={(e) => onUpdateTask({ ...task, estimatedCost: e.target.value })}
                placeholder="0"
            />
        );
      case 'actualCost':
        return (
            <input 
                type="text"
                className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all text-right font-mono"
                value={task.actualCost || ''}
                onClick={e => e.stopPropagation()}
                onChange={(e) => onUpdateTask({ ...task, actualCost: e.target.value })}
                placeholder="0"
            />
        );
      case 'partCount':
        return (
            <div className="w-full px-2 py-1 text-sm text-slate-600 truncate bg-transparent flex justify-center">
                {task.parts?.length || 0}
            </div>
        );
      case 'materials':
         // Read-only aggregation of parts materials
         const materialList = (task.parts || []).map(p => p.material).filter(Boolean).join(', ');
         return (
            <div className="w-full px-2 py-1 text-sm text-slate-600 truncate bg-transparent" title={materialList}>
                {materialList || '-'}
            </div>
         );
      case 'phase':
         return (
             <input 
                 type="text" 
                 value={task.phase || ''}
                 onClick={(e) => e.stopPropagation()}
                 onChange={(e) => onUpdateTask({...task, phase: e.target.value})}
                 className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all"
                 placeholder="-"
             />
         );
      case 'field':
        return (
          <input 
            type="text"
            className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all"
            value={program?.field || ''}
            onClick={e => e.stopPropagation()}
            onChange={(e) => program && onUpdateProject({ ...program, field: e.target.value })}
          />
        );
      case 'customer':
        return (
           <input 
            type="text"
            className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 text-sm text-slate-700 outline-none transition-all"
            value={program?.customer || ''}
            onClick={e => e.stopPropagation()}
            onChange={(e) => program && onUpdateProject({ ...program, customer: e.target.value })}
          />
        );
      case 'dri':
        return (
           <select 
              value={task.assignee?.id || ''}
              onClick={e => e.stopPropagation()}
              onChange={(e) => {
                 const user = users.find(u => u.id === e.target.value);
                 onUpdateTask({ ...task, assignee: user });
              }}
              className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-1 py-1 text-sm text-slate-700 outline-none cursor-pointer"
           >
              <option value="">{t(lang, 'unassigned')}</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
           </select>
        );
      case 'startDate':
        return (
          <input 
             type={task.startDate ? "date" : "text"}
             onFocus={(e) => e.target.type = "date"}
             onBlur={(e) => { if(!e.target.value) e.target.type = "text" }}
             value={format(task.startDate, 'yyyy-MM-dd')}
             onClick={e => e.stopPropagation()}
             onChange={(e) => e.target.value && onUpdateTask({ ...task, startDate: new Date(e.target.value) })}
             className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-1 py-1 text-sm text-slate-700 font-mono outline-none"
          />
        );
      case 'endDate':
        // Hide End Date if status is IN_PROGRESS
        if (task.status === Status.IN_PROGRESS) {
           return <div className="w-full text-center text-slate-300 pointer-events-none select-none">-</div>;
        }
        return (
          <input 
             type={task.endDate ? "date" : "text"}
             onFocus={(e) => e.target.type = "date"}
             onBlur={(e) => { if(!e.target.value) e.target.type = "text" }}
             value={task.endDate ? format(task.endDate, 'yyyy-MM-dd') : ''}
             onClick={e => e.stopPropagation()}
             onChange={(e) => e.target.value && onUpdateTask({ ...task, endDate: new Date(e.target.value) })}
             className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-1 py-1 text-sm text-slate-700 font-mono outline-none"
          />
        );
      case 'deadline':
        return (
          <input 
             type={task.deadline ? "date" : "text"}
             onFocus={(e) => e.target.type = "date"}
             onBlur={(e) => { if(!e.target.value) e.target.type = "text" }}
             value={task.deadline ? format(task.deadline, 'yyyy-MM-dd') : ''}
             onClick={e => e.stopPropagation()}
             onChange={(e) => {
               const date = e.target.value ? new Date(e.target.value) : undefined;
               onUpdateTask({ ...task, deadline: date });
             }}
             className="w-full bg-transparent border border-transparent hover:border-slate-300 focus:bg-white focus:border-blue-500 rounded px-1 py-1 text-sm text-slate-700 font-mono outline-none"
          />
        );
      case 'status':
         return (
            <select
              value={task.status}
              onClick={e => e.stopPropagation()}
              onChange={(e) => onUpdateTask({ ...task, status: e.target.value as Status })}
              className={`w-full text-xs font-medium border-none focus:ring-0 py-1 px-2 rounded cursor-pointer appearance-none text-center outline-none bg-transparent
                ${task.status === Status.DONE ? 'text-green-600' : 
                  task.status === Status.IN_PROGRESS ? 'text-blue-600' :
                  task.status === Status.ON_HOLD ? 'text-orange-600' :
                  'text-slate-600'}
              `}
            >
               {Object.values(Status).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
         );
      case 'priority':
        return (
           <select
             value={task.priority}
             onClick={e => e.stopPropagation()}
             onChange={(e) => onUpdateTask({ ...task, priority: e.target.value as Priority })}
             className={`w-full text-xs font-medium bg-transparent border-none focus:ring-0 py-1 px-1 cursor-pointer appearance-none text-center outline-none
                ${task.priority === Priority.HIGH ? 'text-orange-600' : 'text-slate-600'}
             `}
           >
              {Object.values(Priority).map(p => <option key={p} value={p}>{p}</option>)}
           </select>
        );
      case 'importance':
        return (
           <select
             value={task.importance}
             onClick={e => e.stopPropagation()}
             onChange={(e) => onUpdateTask({ ...task, importance: e.target.value as Importance })}
             className={`w-full text-xs font-medium bg-transparent border-none focus:ring-0 py-1 px-1 cursor-pointer appearance-none text-center outline-none
                ${task.importance === Importance.HIGH ? 'text-pink-600' : 'text-slate-600'}
             `}
           >
              {Object.values(Importance).map(i => <option key={i} value={i}>{i}</option>)}
           </select>
        );
      default:
        return null;
    }
  };

  const Resizer = ({ colKey }: { colKey: string }) => (
    <div
      className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize hover:bg-blue-400/20 group-hover:bg-slate-200/50 transition-colors z-20 flex justify-center"
      onMouseDown={(e) => handleResizeStart(e, colKey)}
      onClick={(e) => e.stopPropagation()}
    >
        <div className="w-px h-full bg-slate-200 group-hover:bg-blue-300"></div>
    </div>
  );

  const FilterInput = ({ colKey }: { colKey: string }) => {
    if (!showFilters) return null;

    const isCategorical = ['status', 'priority', 'importance', 'dri', 'field', 'customer', 'projectCode', 'phase', 'isStarred', ...customColumns].includes(colKey);
    const uniqueValues = isCategorical ? getUniqueValues(colKey) : [];

    return (
        <div className="absolute top-full left-0 right-0 z-30 px-1 py-1 bg-white border-b border-slate-200 shadow-sm">
            {isCategorical ? (
                <div className="relative group">
                    <input 
                        type="text" 
                        placeholder={t(lang, 'filterBy')}
                        value={filters[colKey] || ''}
                        onChange={(e) => setFilters(prev => ({...prev, [colKey]: e.target.value}))}
                        onFocus={() => setActiveDropdown(colKey)}
                        onBlur={() => setTimeout(() => setActiveDropdown(null), 200)}
                        className="w-full text-xs border border-slate-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none pr-6 bg-white text-slate-700"
                        onClick={e => e.stopPropagation()}
                    />
                    {filters[colKey] && (
                        <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                setFilters(prev => ({...prev, [colKey]: ''}));
                            }}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                    {activeDropdown === colKey && uniqueValues.length > 0 && (
                        <div className="absolute top-full left-0 w-full bg-white border border-slate-200 shadow-lg rounded-b max-h-40 overflow-y-auto z-40">
                             {uniqueValues.filter(val => val.toLowerCase().includes((filters[colKey] || '').toLowerCase())).map(val => (
                                 <div 
                                    key={val} 
                                    className="px-2 py-1 text-xs hover:bg-blue-50 cursor-pointer text-slate-700 truncate"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setFilters(prev => ({...prev, [colKey]: val}));
                                    }}
                                 >
                                     {val}
                                 </div>
                             ))}
                        </div>
                    )}
                    {!filters[colKey] && (
                        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1.5 pointer-events-none" />
                    )}
                </div>
            ) : (
                <div className="relative">
                    <input 
                        type="text" 
                        placeholder={t(lang, 'filterBy')}
                        value={filters[colKey] || ''}
                        onChange={(e) => setFilters(prev => ({...prev, [colKey]: e.target.value}))}
                        className="w-full text-xs border border-slate-300 rounded px-1.5 py-1 focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none pr-6 bg-white text-slate-700"
                        onClick={e => e.stopPropagation()}
                    />
                    {filters[colKey] && (
                        <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                setFilters(prev => ({...prev, [colKey]: ''}));
                            }}
                            className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition-colors"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
  }

  return (
    <div className="space-y-4 animate-fade-in flex flex-col h-full">
      {/* Header Toolbar */}
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-200 shrink-0">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t(lang, 'projects')}</h1>
          <p className="text-sm text-slate-500">{t(lang, 'projectsHelp')}</p>
        </div>
        <div className="flex space-x-3 items-center">
          
          <button 
             onClick={() => setShowFilters(!showFilters)}
             className={`p-2 rounded-lg transition-colors border border-slate-200 ${showFilters ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
             title={t(lang, 'filters')}
          >
             <Filter className="w-4 h-4" />
          </button>

          <button 
             onClick={handleDownloadTemplate}
             className="flex items-center px-3 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm"
             title="Download Template"
          >
             <FileSpreadsheet className="w-4 h-4 mr-2" />
             {t(lang, 'template')}
          </button>

          {/* Right Aligned Action Group: Import -> Export -> Add Category -> Add Project */}
          <div className="flex space-x-3 border-l border-slate-200 pl-3 ml-2">
            
            <button 
               onClick={handleImportClick}
               className="flex items-center px-3 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm"
            >
               <Upload className="w-4 h-4 mr-2" />
               {t(lang, 'import')}
            </button>
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              accept=".xlsx, .xls" 
              onChange={handleImportFile} 
            />

            <button 
               onClick={handleExportXLSX}
               className="flex items-center px-3 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm"
            >
               <FileDown className="w-4 h-4 mr-2" />
               {t(lang, 'export')}
            </button>

            <div className="relative">
              <button 
                onClick={() => setIsAddingColumn(!isAddingColumn)}
                className={`flex items-center px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors font-medium text-sm shadow-sm ${isAddingColumn ? 'bg-slate-100' : 'bg-white'}`}
              >
                <Plus className="w-4 h-4 mr-2" />
                {t(lang, 'addCategory')}
              </button>
              {isAddingColumn && (
                <div className="absolute top-full right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-slate-200 p-4 z-50 animate-in fade-in zoom-in-95 duration-200">
                  <div className="flex justify-between items-center mb-3">
                     <h3 className="text-sm font-semibold text-slate-800">New Category</h3>
                     <button onClick={() => setIsAddingColumn(false)} className="text-slate-400 hover:text-slate-600">
                       <X className="w-4 h-4" />
                     </button>
                  </div>
                  <form onSubmit={handleAddCategorySubmit}>
                    <label className="block text-xs font-medium text-slate-500 mb-1.5">Column Name</label>
                    <input 
                      autoFocus
                      type="text" 
                      value={newColName}
                      onChange={e => setNewColName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
                      placeholder="e.g. 3DP SN"
                    />
                    <div className="flex justify-end space-x-2">
                       <button type="button" onClick={() => setIsAddingColumn(false)} className="text-xs px-3 py-2 text-slate-600 hover:bg-slate-100 rounded-md font-medium transition-colors">Cancel</button>
                       <button type="submit" disabled={!newColName.trim()} className="text-xs px-4 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">Add Column</button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Added Add Project Button */}
            <button 
               onClick={handleAddProjectClick}
               className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm shadow-sm"
            >
               <Plus className="w-4 h-4 mr-2" />
               {t(lang, 'addProjectItem')}
            </button>
          </div>
        </div>
      </div>

      {/* Spreadsheet Container */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-auto custom-scrollbar relative">
          <table className="text-left text-sm border-collapse table-fixed" style={{ minWidth: '100%', width: getTotalWidth() }}>
            <thead className="bg-slate-50 sticky top-0 z-10 shadow-sm">
              <tr>
                {/* Fixed Columns: Project Code First, then Started (Star), then Task Name */}
                <th 
                  style={{ width: colWidths['projectCode'] }}
                  className="px-4 py-3 font-semibold text-slate-600 border-b border-slate-200 bg-slate-50 relative group cursor-pointer hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('projectCode')}
                >
                  <div className="flex items-center justify-between">
                     <span>{t(lang, 'projectCode')}</span>
                     <ArrowUpDown className={`w-3 h-3 ml-1 transition-opacity ${sortField === 'projectCode' ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                  </div>
                  <FilterInput colKey="projectCode" />
                  <Resizer colKey="projectCode" />
                </th>

                {/* Started / Starred Column */}
                <th 
                  style={{ width: colWidths['isStarred'] }}
                  className="px-2 py-3 font-semibold text-slate-600 border-b border-slate-200 bg-slate-50 relative group cursor-pointer hover:bg-slate-100 transition-colors text-center"
                  onClick={() => handleSort('isStarred')}
                >
                  <div className="flex items-center justify-center">
                     <span className="text-[10px] uppercase font-bold text-slate-500">{t(lang, 'started')}</span>
                     <ArrowUpDown className={`w-3 h-3 ml-1 transition-opacity ${sortField === 'isStarred' ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                  </div>
                  <FilterInput colKey="isStarred" />
                  <Resizer colKey="isStarred" />
                </th>

                <th 
                  style={{ width: colWidths['title'] }} 
                  onClick={() => handleSort('title')} 
                  className="px-4 py-3 font-semibold text-slate-600 border-b border-slate-200 cursor-pointer hover:bg-slate-100 bg-slate-50 group relative transition-colors"
                >
                   <div className="flex items-center">
                     {t(lang, 'taskName')}
                     <ArrowUpDown className={`w-3 h-3 ml-1 transition-opacity ${sortField === 'title' ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                   </div>
                   <FilterInput colKey="title" />
                   <Resizer colKey="title" />
                </th>

                {/* Reorderable Columns */}
                {columnOrder.map(col => (
                  <th 
                    key={col} 
                    style={{ width: getColWidth(col) }}
                    className="px-2 py-3 font-semibold text-slate-600 border-b border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition-colors relative group"
                    draggable
                    onDragStart={(e) => handleDragStart(e, col)}
                    onDragOver={(e) => handleDragOver(e, col)}
                    onClick={() => handleSort(col)}
                  >
                    <div className="flex items-center space-x-1 justify-between w-full">
                       <div className="flex items-center">
                        {/* Drag handle only for drag start, sort is whole header */}
                        <GripHorizontal className="w-3 h-3 text-slate-300 cursor-move mr-1" />
                        <span className="select-none">{getColumnLabel(col)}</span>
                        <ArrowUpDown className={`w-3 h-3 ml-1 transition-opacity ${sortField === col ? 'opacity-100' : 'opacity-0 group-hover:opacity-50'}`} />
                       </div>
                       
                       {/* Delete Column Button for Custom Columns */}
                       {customColumns.includes(col) && onDeleteColumn && (
                         <button 
                            onMouseDown={(e) => e.stopPropagation()} // Prevent drag/sort start
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onDeleteColumn(col);
                            }}
                            className="p-1.5 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 relative z-50 transition-colors ml-1 shrink-0"
                            title={`Delete ${col}`}
                         >
                            <X className="w-3.5 h-3.5" />
                         </button>
                       )}
                    </div>
                    <FilterInput colKey={col} />
                    <Resizer colKey={col} />
                  </th>
                ))}

                {/* Actions (Fixed width) */}
                <th className="px-4 py-3 font-semibold text-slate-600 border-b border-slate-200 text-right bg-slate-50 w-[100px]">
                  {t(lang, 'actions')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAndSortedTasks.map((task) => {
                const program = getProgram(task.projectId);
                return (
                  <tr 
                    key={task.id} 
                    className={`transition-colors group cursor-pointer hover:bg-slate-50`}
                    onDoubleClick={() => setSelectedTask(task)}
                  >
                    {/* Project Code */}
                    <td className="px-4 py-3 text-slate-600">
                      <div className="flex items-center w-full">
                         <input 
                           type="text"
                           value={program?.code || ''}
                           onClick={(e) => e.stopPropagation()}
                           onChange={(e) => program && onUpdateProject({ ...program, code: e.target.value })}
                           className="w-full bg-transparent border-none p-0 text-slate-600 focus:ring-0 truncate font-mono text-xs"
                         />
                      </div>
                    </td>

                    {/* Started / Starred Toggle */}
                    <td className="px-2 py-3 text-center">
                         <button 
                            onClick={(e) => {
                                e.stopPropagation();
                                onUpdateTask({ ...task, isStarred: !task.isStarred });
                            }}
                            className={`p-1 rounded-full transition-colors ${task.isStarred ? 'text-yellow-400 hover:text-yellow-500' : 'text-slate-200 hover:text-slate-400'}`}
                            title="Toggle Started"
                         >
                             <Star className={`w-4 h-4 ${task.isStarred ? 'fill-yellow-400' : ''}`} />
                         </button>
                    </td>

                    {/* Task Name */}
                    <td className="px-4 py-3">
                       <input 
                         type="text" 
                         value={task.title}
                         onClick={(e) => e.stopPropagation()}
                         onChange={(e) => onUpdateTask({...task, title: e.target.value})}
                         className="w-full bg-transparent border-none p-0 font-medium text-slate-900 focus:ring-0 focus:text-blue-600 hover:text-blue-600 truncate"
                       />
                    </td>

                    {/* Reorderable Cells */}
                    {columnOrder.map(col => (
                      <td key={col} className="px-2 py-3 overflow-hidden">
                        {renderCellContent(task, col)}
                      </td>
                    ))}

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                       <div className="flex justify-end space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button onClick={(e) => { e.stopPropagation(); setSelectedTask(task); }} className="p-1 hover:bg-slate-200 rounded text-slate-500">
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); onDeleteTask(task.id); }} className="p-1 hover:bg-red-50 rounded text-red-500">
                            <Trash2 className="w-4 h-4" />
                          </button>
                       </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
      
      <ImportWizard 
        isOpen={importWizardOpen} 
        onClose={() => { setImportWizardOpen(false); setPendingWorkbook(null); setFileHeaders([]); }} 
        fileHeaders={fileHeaders} 
        onConfirm={handleConfirmImport} 
        lang={lang} 
      />
    </div>
  );
};

export default ProjectsSpreadsheet;