import React, { useState, useEffect, useMemo } from 'react';
import { Task, Status, Priority, Importance, Language, User, TaskStage, Project, ProjectPart } from '../types';
import { t } from '../translations';
import { X, Calendar, User as UserIcon, AlertTriangle, Briefcase, Activity, Trash2, Save, Layers, Flag, Plus, RefreshCw, Hash, UserCheck, Check, Box, Trash, DollarSign } from 'lucide-react';
import { format, addDays } from '../constants';
import { MOCK_PROJECTS } from '../constants';

interface TaskDetailModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (task: Task) => void;
  onDelete: (taskId: string) => void;
  onUpdateProject?: (project: Project) => void; // Optional to support updating project fields
  projects?: Project[];
  lang: Language;
  users: User[];
}

const TaskDetailModal: React.FC<TaskDetailModalProps> = ({ task, isOpen, onClose, onSave, onDelete, onUpdateProject, projects, lang, users }) => {
  const [editedTask, setEditedTask] = useState<Task | null>(null);
  const [projectCode, setProjectCode] = useState('');
  const [customer, setCustomer] = useState('');
  
  // Validation State
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuggestions, setCodeSuggestions] = useState<string[]>([]);

  useEffect(() => {
    if (task) {
        setEditedTask({
            ...task,
            phase: task.phase || 'DFAM', // Default phase if empty
            parts: task.parts || [] // Ensure parts array exists
        });
        // Use passed projects or fallback to mock
        const sourceProjects = projects || MOCK_PROJECTS;
        const proj = sourceProjects.find(p => p.id === task.projectId);
        setProjectCode(proj?.code || '');
        setCustomer(proj?.customer || '');
        setCodeError(null);
        setCodeSuggestions([]);
    } else {
        setEditedTask(null);
    }
  }, [task, projects]);

  // Calculate max codes for D and O series
  const maxCodes = useMemo(() => {
    const sourceProjects = projects || MOCK_PROJECTS;
    let maxD = 0;
    let maxO = 0;

    sourceProjects.forEach(p => {
      const code = p.code.toUpperCase();
      // Match D followed by digits, allow - or _ separators
      const dMatch = code.match(/^D[-_]?(\d+)$/);
      if (dMatch) {
         const val = parseInt(dMatch[1], 10);
         if (val > maxD) maxD = val;
      }
      
      const oMatch = code.match(/^O[-_]?(\d+)$/);
      if (oMatch) {
         const val = parseInt(oMatch[1], 10);
         if (val > maxO) maxO = val;
      }
    });
    
    return { maxD, maxO };
  }, [projects]);

  const validateCode = (code: string) => {
    if (!editedTask) return;
    const sourceProjects = projects || MOCK_PROJECTS;
    
    // Check if code exists on a DIFFERENT project
    const exists = sourceProjects.some(p => 
        p.code.toLowerCase() === code.trim().toLowerCase() && 
        p.id !== editedTask.projectId
    );

    if (exists) {
        setCodeError(`Project Code "${code}" is taken.`);
        
        // Generate suggestions
        const suggestions = [];

        // 1. Next in Sequence (e.g., D103 -> D104)
        const match = code.match(/^([a-zA-Z]+)(\d+)$/);
        if (match) {
            const prefix = match[1];
            let maxNum = 0;
            sourceProjects.forEach(p => {
                const m = p.code.match(new RegExp(`^${prefix}(\\d+)$`));
                if (m) {
                    const n = parseInt(m[1]);
                    if (n > maxNum) maxNum = n;
                }
            });
            suggestions.push(`${prefix}${maxNum + 1}`);
        }

        // 2. Variant (e.g., D103 -> D103-a)
        let suffixChar = 'a';
        let variant = `${code}-${suffixChar}`;
        while (sourceProjects.some(p => p.code.toLowerCase() === variant.toLowerCase())) {
            suffixChar = String.fromCharCode(suffixChar.charCodeAt(0) + 1);
            variant = `${code}-${suffixChar}`;
        }
        suggestions.push(variant);

        setCodeSuggestions(suggestions);
    } else {
        setCodeError(null);
        setCodeSuggestions([]);
    }
  };

  // Run validation when projectCode changes
  useEffect(() => {
    if(projectCode) validateCode(projectCode);
  }, [projectCode]);

  const handleApplySuggestion = (suggestion: string) => {
    setProjectCode(suggestion);
    setCodeError(null);
    setCodeSuggestions([]);
  };

  if (!isOpen || !editedTask) return null;

  const handleSave = () => {
    if (editedTask) {
      if (codeError) {
         // Prevent saving if there's a hard duplicate error that wasn't resolved
         // However, if the user insists on a duplicate (maybe different casing or intentional), we might just warn.
         // Given the prompt "Code should not repeat", we block it.
         alert("Please fix the Project Code duplicate before saving.");
         return;
      }

      onSave(editedTask);
      
      // Update Project Data if callback provided
      if (onUpdateProject) {
          const sourceProjects = projects || MOCK_PROJECTS;
          const proj = sourceProjects.find(p => p.id === editedTask.projectId);
          if (proj && (proj.code !== projectCode || proj.customer !== customer)) {
              onUpdateProject({ ...proj, code: projectCode, customer: customer });
          }
      }
      onClose(); 
    }
  };

  const handleChange = (field: keyof Task, value: any) => {
    setEditedTask(prev => prev ? { ...prev, [field]: value } : null);
  };

  // Stage Management
  const handleAddStage = () => {
    const newStage: TaskStage = {
        id: `s-${Date.now()}`,
        name: 'New Stage',
        startDate: new Date(),
        endDate: addDays(new Date(), 2)
    };
    const updatedStages = [...(editedTask.stages || []), newStage];
    handleChange('stages', updatedStages);
  };

  const handleUpdateStage = (stageId: string, field: keyof TaskStage, value: any) => {
    const updatedStages = editedTask.stages?.map(s => 
        s.id === stageId ? { ...s, [field]: value } : s
    );
    handleChange('stages', updatedStages);
  };

  const handleRemoveStage = (stageId: string) => {
    const updatedStages = editedTask.stages?.filter(s => s.id !== stageId);
    handleChange('stages', updatedStages);
  };

  // Parts Management
  const handleAddPart = () => {
    const newPart: ProjectPart = {
        id: `pt-${Date.now()}`,
        name: '',
        material: '',
        volume: '',
        quantity: 1
    };
    const updatedParts = [...(editedTask.parts || []), newPart];
    handleChange('parts', updatedParts);
  };

  const handleUpdatePart = (partId: string, field: keyof ProjectPart, value: any) => {
    const updatedParts = editedTask.parts?.map(p => 
        p.id === partId ? { ...p, [field]: value } : p
    );
    handleChange('parts', updatedParts);
  };

  const handleRemovePart = (partId: string) => {
    const updatedParts = editedTask.parts?.filter(p => p.id !== partId);
    handleChange('parts', updatedParts);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden transform transition-all scale-100 animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <div className="flex items-center space-x-3">
             <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                <Briefcase className="w-5 h-5" />
             </div>
             <div>
               <h2 className="text-lg font-bold text-slate-900">{t(lang, 'taskDetails')}</h2>
             </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1 hover:bg-slate-200 rounded-full">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Body - Scrollable */}
        <div className="p-6 overflow-y-auto flex-1 custom-scrollbar">
          <div className="space-y-6">
            
            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'taskName')}</label>
              <input 
                type="text" 
                value={editedTask.title}
                onChange={(e) => handleChange('title', e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-slate-900 font-medium"
              />
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Project Code */}
                <div>
                   <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'projectCode')}</label>
                   <div className="relative">
                      <Hash className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${codeError ? 'text-red-500' : 'text-slate-400'}`} />
                      <input 
                        type="text" 
                        value={projectCode}
                        onChange={(e) => setProjectCode(e.target.value)} 
                        className={`w-full pl-9 px-3 py-2 bg-white border rounded-lg focus:ring-2 focus:ring-blue-500 font-mono text-slate-900 ${codeError ? 'border-red-300 bg-red-50 focus:border-red-500' : 'border-slate-300 focus:border-blue-500'}`}
                      />
                   </div>
                   <div className="text-[10px] text-slate-400 mt-1.5 flex items-center space-x-3">
                       <span>Max D#: <strong className="text-slate-600 font-mono">D{maxCodes.maxD || '000'}</strong></span>
                       <span>Max O#: <strong className="text-slate-600 font-mono">O{maxCodes.maxO || '000'}</strong></span>
                   </div>
                   {codeError && (
                       <div className="mt-2 text-xs">
                          <div className="flex items-center text-red-600 mb-1 font-medium">
                              <AlertTriangle className="w-3 h-3 mr-1" />
                              {codeError}
                          </div>
                          <div className="flex flex-wrap gap-2">
                             {codeSuggestions.map(s => (
                                 <button 
                                    key={s} 
                                    onClick={() => handleApplySuggestion(s)}
                                    className="flex items-center bg-green-50 text-green-700 border border-green-200 px-2 py-1 rounded hover:bg-green-100 transition-colors"
                                    title="Click to use this code"
                                 >
                                    <Check className="w-3 h-3 mr-1" />
                                    Use {s}
                                 </button>
                             ))}
                          </div>
                       </div>
                   )}
                </div>

                {/* Customer */}
                <div>
                   <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'customer')}</label>
                   <div className="relative">
                      <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input 
                        type="text" 
                        value={customer}
                        onChange={(e) => setCustomer(e.target.value)} 
                        className="w-full pl-9 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                        placeholder="Client Name"
                      />
                   </div>
                </div>

                {/* Assignee (Moved UP per request) */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'assignee')}</label>
                  <select 
                    value={editedTask.assignee?.id || ''}
                    onChange={(e) => {
                      const user = users.find(u => u.id === e.target.value);
                      handleChange('assignee', user);
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                  >
                    <option value="">{t(lang, 'unassigned')}</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>{user.name}</option>
                    ))}
                  </select>
                </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'description')}</label>
              <textarea 
                value={editedTask.description || ''}
                onChange={(e) => handleChange('description', e.target.value)}
                rows={3}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all text-slate-900 resize-none"
              />
            </div>

            {/* Cost Fields */}
            <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1 uppercase">{t(lang, 'estimatedCost')}</label>
                    <div className="relative">
                        <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input 
                            type="text" 
                            value={editedTask.estimatedCost || ''}
                            onChange={(e) => handleChange('estimatedCost', e.target.value)}
                            className="w-full pl-8 px-2 py-1.5 bg-white border border-slate-200 rounded text-sm text-slate-900 focus:ring-1 focus:ring-blue-500 outline-none"
                            placeholder="0.00"
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1 uppercase">{t(lang, 'actualCost')}</label>
                    <div className="relative">
                        <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input 
                            type="text" 
                            value={editedTask.actualCost || ''}
                            onChange={(e) => handleChange('actualCost', e.target.value)}
                            className="w-full pl-8 px-2 py-1.5 bg-white border border-slate-200 rounded text-sm text-slate-900 focus:ring-1 focus:ring-blue-500 outline-none"
                            placeholder="0.00"
                        />
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Project Phase */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'phase')}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                     <Layers className="h-4 w-4 text-slate-400" />
                  </div>
                  <input 
                    type="text"
                    value={editedTask.phase || ''}
                    onChange={(e) => handleChange('phase', e.target.value)}
                    placeholder="e.g. DVT, EVT"
                    className="w-full pl-10 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                  />
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'status')}</label>
                <select 
                  value={editedTask.status}
                  onChange={(e) => handleChange('status', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                >
                  {Object.values(Status).map(status => (
                    <option key={status} value={status}>{status === Status.ON_HOLD ? t(lang, 'onHold') : status}</option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'priority')}</label>
                <select 
                  value={editedTask.priority}
                  onChange={(e) => handleChange('priority', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                >
                  {Object.values(Priority).map(p => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>

              {/* Importance */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">{t(lang, 'importance')}</label>
                <select 
                  value={editedTask.importance}
                  onChange={(e) => handleChange('importance', e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                >
                  {Object.values(Importance).map(i => (
                    <option key={i} value={i}>{i}</option>
                  ))}
                </select>
              </div>

              {/* Start Date */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1 flex justify-between items-center">
                   {t(lang, 'startDate')}
                   <button 
                       type="button" 
                       onClick={() => handleChange('startDate', new Date())} 
                       className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 hover:bg-blue-100 transition-colors"
                   >
                      {t(lang, 'today')}
                   </button>
                </label>
                <input 
                  type="date"
                  value={format(editedTask.startDate, 'yyyy-MM-dd')}
                  onChange={(e) => handleChange('startDate', new Date(e.target.value))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                />
              </div>

              {/* End Date */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1 flex justify-between items-center">
                   {t(lang, 'endDate')}
                   <div className="space-x-2">
                       <button 
                           type="button" 
                           onClick={() => handleChange('endDate', new Date())} 
                           className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded border border-blue-100 hover:bg-blue-100 transition-colors"
                        >
                          {t(lang, 'today')}
                       </button>
                       <button 
                           type="button" 
                           onClick={() => handleChange('endDate', undefined)} 
                           className="text-xs bg-red-50 text-red-500 px-2 py-0.5 rounded border border-red-100 hover:bg-red-100 transition-colors"
                        >
                          No End Date
                       </button>
                   </div>
                </label>
                <input 
                  type="date"
                  value={editedTask.endDate ? format(editedTask.endDate, 'yyyy-MM-dd') : ''}
                  onChange={(e) => handleChange('endDate', e.target.value ? new Date(e.target.value) : undefined)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                />
              </div>

              {/* Deadline */}
              <div>
                 <label className="block text-sm font-medium text-slate-700 mb-1 flex items-center justify-between">
                    <span className="flex items-center"><Flag className="w-3 h-3 mr-1 text-red-500" /> {t(lang, 'dueDate')} <span className="text-slate-400 ml-1 font-normal">({t(lang, 'optional')})</span></span>
                    <button 
                        type="button" 
                        onClick={() => handleChange('deadline', undefined)} 
                        className="text-xs bg-red-50 text-red-500 px-2 py-0.5 rounded border border-red-100 hover:bg-red-100 transition-colors"
                    >
                        No Due Date
                    </button>
                 </label>
                 <input 
                  type="date"
                  value={editedTask.deadline ? format(editedTask.deadline, 'yyyy-MM-dd') : ''}
                  onChange={(e) => handleChange('deadline', e.target.value ? new Date(e.target.value) : undefined)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
                />
              </div>
            </div>

            {/* Parts & Materials Management */}
            <div className="bg-white p-4 rounded-lg border border-slate-200 border-dashed border-2 relative">
                <div className="flex justify-between items-center mb-3">
                    <h4 className="text-sm font-bold text-slate-700 flex items-center">
                        <Box className="w-4 h-4 mr-2 text-blue-500" />
                        {t(lang, 'partsAndMaterials')}
                    </h4>
                    <button 
                        onClick={handleAddPart}
                        className="text-xs flex items-center bg-blue-50 text-blue-600 border border-blue-200 px-3 py-1.5 rounded hover:bg-blue-100 transition-colors"
                    >
                        <Plus className="w-3 h-3 mr-1" />
                        {t(lang, 'addPart')}
                    </button>
                </div>
                
                <div className="space-y-2">
                    {editedTask.parts && editedTask.parts.length > 0 ? (
                         <div className="grid grid-cols-12 gap-2 mb-1 px-2">
                             <div className="col-span-3 text-[10px] font-bold text-slate-400 uppercase">{t(lang, 'partName')}</div>
                             <div className="col-span-3 text-[10px] font-bold text-slate-400 uppercase">{t(lang, 'material')}</div>
                             <div className="col-span-3 text-[10px] font-bold text-slate-400 uppercase">{t(lang, 'volume')}</div>
                             <div className="col-span-2 text-[10px] font-bold text-slate-400 uppercase">{t(lang, 'quantity')}</div>
                             <div className="col-span-1"></div>
                         </div>
                    ) : null }

                    {editedTask.parts && editedTask.parts.length > 0 ? (
                        editedTask.parts.map((part) => (
                            <div key={part.id} className="grid grid-cols-12 gap-2 items-center group">
                                <div className="col-span-3">
                                    <input 
                                        type="text" 
                                        value={part.name}
                                        onChange={(e) => handleUpdatePart(part.id, 'name', e.target.value)}
                                        className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 focus:border-blue-500 outline-none bg-white"
                                        placeholder="e.g. Housing"
                                    />
                                </div>
                                <div className="col-span-3">
                                    <input 
                                        type="text" 
                                        value={part.material}
                                        onChange={(e) => handleUpdatePart(part.id, 'material', e.target.value)}
                                        className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 focus:border-blue-500 outline-none bg-white"
                                        placeholder="e.g. PLA"
                                    />
                                </div>
                                <div className="col-span-3">
                                    <input 
                                        type="text" 
                                        value={part.volume || ''}
                                        onChange={(e) => handleUpdatePart(part.id, 'volume', e.target.value)}
                                        className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 focus:border-blue-500 outline-none bg-white"
                                        placeholder="e.g. 150ml"
                                    />
                                </div>
                                <div className="col-span-2">
                                    <input 
                                        type="number" 
                                        value={part.quantity || 0}
                                        onChange={(e) => handleUpdatePart(part.id, 'quantity', parseInt(e.target.value) || 0)}
                                        className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 focus:border-blue-500 outline-none bg-white"
                                        placeholder="1"
                                    />
                                </div>
                                <div className="col-span-1 flex justify-center">
                                    <button 
                                        onClick={() => handleRemovePart(part.id)}
                                        className="text-slate-300 hover:text-red-500 transition-colors"
                                    >
                                        <Trash className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="text-center py-4 text-xs text-slate-400 italic bg-slate-50 rounded">
                            No parts defined. Add parts to track materials.
                        </div>
                    )}
                </div>
            </div>

            {/* Stage Management */}
            <div className="bg-white p-4 rounded-lg border border-slate-200">
                <div className="flex justify-between items-center mb-3">
                    <h4 className="text-sm font-bold text-slate-700">{t(lang, 'stages')}</h4>
                    <button 
                        onClick={handleAddStage}
                        className="text-xs flex items-center bg-blue-50 text-blue-600 border border-blue-200 px-3 py-1.5 rounded hover:bg-blue-100 transition-colors"
                    >
                        <Plus className="w-3 h-3 mr-1" />
                        {t(lang, 'addStage')}
                    </button>
                </div>
                
                <div className="space-y-3">
                    {editedTask.stages && editedTask.stages.length > 0 ? (
                        editedTask.stages.map((stage, idx) => (
                            <div key={stage.id} className="bg-white p-3 rounded border border-slate-200 shadow-sm relative group">
                                <button 
                                    onClick={() => handleRemoveStage(stage.id)}
                                    className="absolute top-2 right-2 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                                
                                <div className="mb-2">
                                    <label className="text-[10px] uppercase text-slate-400 font-bold mb-0.5 block">{t(lang, 'stageName')}</label>
                                    <input 
                                        type="text" 
                                        value={stage.name}
                                        onChange={(e) => handleUpdateStage(stage.id, 'name', e.target.value)}
                                        className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 focus:border-blue-500 outline-none bg-white"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[10px] uppercase text-slate-400 font-bold mb-0.5 block">{t(lang, 'startDate')}</label>
                                        <input 
                                            type="date"
                                            value={format(stage.startDate, 'yyyy-MM-dd')}
                                            onChange={(e) => handleUpdateStage(stage.id, 'startDate', new Date(e.target.value))}
                                            className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 outline-none bg-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] uppercase text-slate-400 font-bold mb-0.5 block">{t(lang, 'endDate')}</label>
                                        <input 
                                            type="date"
                                            value={format(stage.endDate, 'yyyy-MM-dd')}
                                            onChange={(e) => handleUpdateStage(stage.id, 'endDate', new Date(e.target.value))}
                                            className="w-full text-xs text-slate-900 border border-slate-300 rounded px-2 py-1.5 outline-none bg-white"
                                        />
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="text-center py-4 text-xs text-slate-400 italic bg-slate-50 rounded border border-dashed border-slate-200">
                            No stages defined. Add a stage to track sub-phases.
                        </div>
                    )}
                </div>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex justify-end shrink-0">
          <div className="flex space-x-3">
             <button 
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
             >
                {t(lang, 'cancel')}
             </button>
             <button 
                onClick={handleSave}
                disabled={!!codeError}
                className={`px-4 py-2 text-white rounded-lg text-sm font-medium transition-colors flex items-center shadow-sm ${codeError ? 'bg-slate-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'}`}
             >
                <Save className="w-4 h-4 mr-2" />
                {t(lang, 'save')}
             </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TaskDetailModal;