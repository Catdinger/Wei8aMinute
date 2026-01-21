import React, { useState, useEffect } from 'react';
import { X, AlertTriangle } from 'lucide-react';

interface WorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
  initialValue?: string;
  title: string;
  saveLabel?: string;
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({ isOpen, onClose, onSave, initialValue = '', title, saveLabel = 'Save' }) => {
  const [name, setName] = useState(initialValue);

  useEffect(() => {
    setName(initialValue);
  }, [initialValue, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
        <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSave(name); }} className="p-4">
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm text-slate-900"
            placeholder="Workspace Name"
          />
          <div className="mt-4 flex justify-end space-x-2">
            <button type="button" onClick={onClose} className="px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
            <button type="submit" disabled={!name.trim()} className="px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 transition-colors">{saveLabel}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DeleteConfirmProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  groupName: string;
  title?: string;
}

export const DeleteConfirmDialog: React.FC<DeleteConfirmProps> = ({ isOpen, onClose, onConfirm, groupName, title = 'Delete Workspace?' }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
         <div className="p-5">
            <div className="flex items-center space-x-3 mb-3 text-red-600">
               <div className="p-2 bg-red-100 rounded-full shrink-0">
                  <AlertTriangle className="w-6 h-6" />
               </div>
               <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            </div>
            <p className="text-sm text-slate-600 mb-4">
               Are you sure you want to delete <strong>{groupName}</strong>? 
               All projects and tasks within this workspace will be permanently removed.
            </p>
            <div className="flex justify-end space-x-3">
               <button onClick={onClose} className="px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
               <button onClick={onConfirm} className="px-3 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg shadow-sm transition-colors">Delete</button>
            </div>
         </div>
      </div>
    </div>
  );
};
