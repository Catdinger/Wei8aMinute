import React, { useState } from 'react';
import { X, Trash2, RefreshCcw, FolderOpen, Users, AlertTriangle } from 'lucide-react';

interface ResetWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (options: { clearProjects: boolean; clearStaff: boolean; factoryReset: boolean }) => void;
}

export const ResetWizard: React.FC<ResetWizardProps> = ({ isOpen, onClose, onConfirm }) => {
  const [clearProjects, setClearProjects] = useState(false);
  const [clearStaff, setClearStaff] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm({ clearProjects, clearStaff, factoryReset: false });
    setClearProjects(false);
    setClearStaff(false);
    onClose();
  };

  const handleFactoryReset = () => {
    if (confirm("Are you sure? This will wipe EVERYTHING including settings, history, and all data, then reload the page.")) {
        onConfirm({ clearProjects: true, clearStaff: true, factoryReset: true });
        onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
        <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h3 className="font-semibold text-slate-900 flex items-center">
                    <RefreshCcw className="w-5 h-5 mr-2 text-slate-500" />
                    Reset Data
                </h3>
                <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
                    <X className="w-5 h-5" />
                </button>
            </div>
            
            <div className="p-6 space-y-4">
                <p className="text-sm text-slate-600">Select the data you want to remove. This action cannot be undone.</p>
                
                <div 
                    className={`flex items-start p-3 border rounded-lg cursor-pointer transition-colors ${clearProjects ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
                    onClick={() => setClearProjects(!clearProjects)}
                >
                    <div className={`mt-0.5 mr-3 w-5 h-5 rounded border flex items-center justify-center transition-colors ${clearProjects ? 'bg-red-500 border-red-500 text-white' : 'border-slate-300'}`}>
                        {clearProjects && <Trash2 className="w-3 h-3" />}
                    </div>
                    <div>
                        <h4 className="text-sm font-medium text-slate-900 flex items-center"><FolderOpen className="w-4 h-4 mr-1.5 opacity-50" /> Clear Projects & Workspaces</h4>
                        <p className="text-xs text-slate-500 mt-0.5">Removes all projects, tasks, groups, and custom columns.</p>
                    </div>
                </div>

                <div 
                    className={`flex items-start p-3 border rounded-lg cursor-pointer transition-colors ${clearStaff ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
                    onClick={() => setClearStaff(!clearStaff)}
                >
                    <div className={`mt-0.5 mr-3 w-5 h-5 rounded border flex items-center justify-center transition-colors ${clearStaff ? 'bg-red-500 border-red-500 text-white' : 'border-slate-300'}`}>
                        {clearStaff && <Trash2 className="w-3 h-3" />}
                    </div>
                    <div>
                        <h4 className="text-sm font-medium text-slate-900 flex items-center"><Users className="w-4 h-4 mr-1.5 opacity-50" /> Clear Staff Directory</h4>
                        <p className="text-xs text-slate-500 mt-0.5">Removes all staff members. Tasks will be unassigned.</p>
                    </div>
                </div>

                <div className="pt-4 border-t border-slate-100 mt-4 text-center">
                    <button 
                        onClick={handleFactoryReset}
                        className="text-xs text-red-500 hover:text-red-700 underline flex items-center justify-center w-full gap-1"
                    >
                        <AlertTriangle className="w-3 h-3" />
                        Perform Factory Reset (Wipe All Data)
                    </button>
                </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end space-x-3">
                <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button 
                    onClick={handleConfirm} 
                    disabled={!clearProjects && !clearStaff}
                    className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center shadow-sm"
                >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Reset Selected
                </button>
            </div>
        </div>
    </div>
  );
};
