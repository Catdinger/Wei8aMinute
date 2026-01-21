import React, { useState, useEffect } from 'react';
import { X, ArrowRight, FileSpreadsheet, AlertCircle, Check } from 'lucide-react';
import { t } from '../translations';
import { Language } from '../types';

interface ImportWizardProps {
  isOpen: boolean;
  onClose: () => void;
  fileHeaders: string[]; // All unique headers found in the file
  onConfirm: (mapping: Record<string, string>) => void; // map[fileHeader] = systemFieldKey
  lang: Language;
}

// System fields available for mapping
export const SYSTEM_FIELDS = [
  { key: 'IGNORE', label: '(Skip Column)', color: 'text-slate-400' },
  { key: 'NEW_CUSTOM', label: 'Create New Column', color: 'text-blue-600 font-semibold' },
  { key: 'projectCode', label: 'Project Code', color: 'text-slate-900' },
  { key: 'taskName', label: 'Project Name', color: 'text-slate-900' },
  { key: 'dri', label: 'DRI / Assignee', color: 'text-slate-900' },
  { key: 'status', label: 'Status', color: 'text-slate-900' },
  { key: 'phase', label: 'Phase', color: 'text-slate-900' },
  { key: 'priority', label: 'Urgency', color: 'text-slate-900' },
  { key: 'importance', label: 'Importance', color: 'text-slate-900' },
  { key: 'startDate', label: 'Start Date', color: 'text-slate-900' },
  { key: 'endDate', label: 'End Date', color: 'text-slate-900' },
  { key: 'dueDate', label: 'Deadline', color: 'text-slate-900' },
  { key: 'field', label: 'Industry / Field', color: 'text-slate-900' },
  { key: 'customer', label: 'Customer', color: 'text-slate-900' },
  { key: 'description', label: 'Description / Notes', color: 'text-slate-900' },
  { key: 'started', label: 'Starred / Started', color: 'text-slate-900' },
  { key: 'partCount', label: 'Part Count', color: 'text-slate-900' },
  { key: 'materials', label: 'Materials', color: 'text-slate-900' },
  { key: 'estimatedCost', label: 'Estimated Cost', color: 'text-slate-900' },
  { key: 'actualCost', label: 'Actual Cost', color: 'text-slate-900' },
];

export const getAutoMapping = (headers: string[]): Record<string, string> => {
  const initialMap: Record<string, string> = {};
  
  headers.forEach(header => {
    const h = header.toLowerCase().trim();
    if (!h) return;

    // Exact or Fuzzy Matches
    if (h === 'id' || h === '__rownum__') {
         initialMap[header] = 'IGNORE';
    } else if (['project code', 'code', '项目编号', 'projectcode'].includes(h)) initialMap[header] = 'projectCode';
    else if (['project name', 'name', 'task', 'task name', '名称', '项目名称', 'taskname'].includes(h)) initialMap[header] = 'taskName';
    else if (['dri', 'assignee', 'owner', '负责人'].includes(h)) initialMap[header] = 'dri';
    else if (['status', 'state', '状态'].includes(h)) initialMap[header] = 'status';
    else if (['phase', 'stage', '阶段'].includes(h)) initialMap[header] = 'phase';
    else if (['priority', 'urgency', '紧急程度'].includes(h)) initialMap[header] = 'priority';
    else if (['importance', '重要性'].includes(h)) initialMap[header] = 'importance';
    else if (['start date', 'start', '开始日期', 'startdate'].includes(h)) initialMap[header] = 'startDate';
    else if (['end date', 'end', '结束日期', 'enddate'].includes(h)) initialMap[header] = 'endDate';
    else if (['due date', 'deadline', '截止日期', 'duedate'].includes(h)) initialMap[header] = 'dueDate';
    else if (['field', 'industry', '行业'].includes(h)) initialMap[header] = 'field';
    else if (['customer', 'client', '客户'].includes(h)) initialMap[header] = 'customer';
    else if (['description', 'notes', 'memo', '备注', '描述'].includes(h)) initialMap[header] = 'description';
    else if (['starred', 'started', 'star', '星标'].includes(h)) initialMap[header] = 'started';
    else if (['part count', 'parts', 'count', '零件数量', '零件种类数', 'partcount'].includes(h)) initialMap[header] = 'partCount';
    else if (['materials', 'material', '材料'].includes(h)) initialMap[header] = 'materials';
    else if (['estimated cost', 'estimate', 'cost', '成本预估', 'estimatedcost'].includes(h)) initialMap[header] = 'estimatedCost';
    else if (['actual cost', 'actual', 'spent', '实际成本', 'actualcost'].includes(h)) initialMap[header] = 'actualCost';
    else {
      // Default to IGNORE for unknown columns to prevent clutter
      initialMap[header] = 'IGNORE';
    }
  });
  
  return initialMap;
};

export const ImportWizard: React.FC<ImportWizardProps> = ({ isOpen, onClose, fileHeaders, onConfirm, lang }) => {
  const [mapping, setMapping] = useState<Record<string, string>>({});

  // Auto-map logic on open
  useEffect(() => {
    if (isOpen && fileHeaders.length > 0) {
      setMapping(getAutoMapping(fileHeaders));
    }
  }, [isOpen, fileHeaders]);

  if (!isOpen) return null;

  const handleConfirm = () => {
    onConfirm(mapping);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh] animate-in fade-in zoom-in duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50 rounded-t-xl">
          <div className="flex items-center space-x-3">
             <div className="p-2 bg-green-100 text-green-600 rounded-lg">
                <FileSpreadsheet className="w-5 h-5" />
             </div>
             <div>
               <h2 className="text-lg font-bold text-slate-900">Import Mapping</h2>
               <p className="text-xs text-slate-500">Map columns from your file to system fields</p>
             </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
           <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
              <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                          <th className="px-4 py-3 font-semibold text-slate-600 w-1/3">Source Header</th>
                          <th className="px-4 py-3 w-8"></th>
                          <th className="px-4 py-3 font-semibold text-slate-600">Map To Field</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                      {fileHeaders.filter(h => h !== 'ID' && h !== '__rowNum__').map(header => (
                          <tr key={header} className="hover:bg-slate-50 transition-colors">
                              <td className="px-4 py-3 font-medium text-slate-700 truncate" title={header}>
                                  {header}
                              </td>
                              <td className="px-4 py-3 text-center text-slate-400">
                                  <ArrowRight className="w-4 h-4 mx-auto" />
                              </td>
                              <td className="px-4 py-3">
                                  <select 
                                    className={`w-full border-slate-300 rounded-md text-sm focus:ring-blue-500 focus:border-blue-500 p-1.5 bg-white
                                      ${mapping[header] === 'IGNORE' ? 'text-slate-400 italic' : 
                                        mapping[header] === 'NEW_CUSTOM' ? 'text-blue-600 font-semibold' : 'text-slate-900'}`
                                    }
                                    value={mapping[header] || 'IGNORE'}
                                    onChange={(e) => setMapping(prev => ({...prev, [header]: e.target.value}))}
                                  >
                                      {SYSTEM_FIELDS.map(field => (
                                          <option key={field.key} value={field.key} className={`bg-white ${field.color}`}>
                                              {field.label}
                                          </option>
                                      ))}
                                  </select>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
           </div>
           
           <div className="mt-4 flex items-start p-3 bg-blue-50 text-blue-700 rounded-lg text-sm border border-blue-100">
              <AlertCircle className="w-5 h-5 mr-2 shrink-0" />
              <p>
                Columns mapped to <strong>(Skip Column)</strong> will be ignored. 
                Columns mapped to <strong>Create New Column</strong> will be added to your workspace as custom fields.
              </p>
           </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex justify-end space-x-3 bg-white rounded-b-xl">
           <button onClick={onClose} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors">
              Cancel
           </button>
           <button onClick={handleConfirm} className="px-6 py-2 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors shadow-sm flex items-center">
              <Check className="w-4 h-4 mr-2" />
              Confirm Import
           </button>
        </div>
      </div>
    </div>
  );
};
