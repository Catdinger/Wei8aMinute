import React from 'react';
import { Project, Task, Status, Language } from '../types';
import { format } from '../constants';
import { ChevronRight, MoreHorizontal, Folder, FolderOpen, Trash2 } from 'lucide-react';
import { t } from '../translations';

interface ProjectsListProps {
  projects: Project[];
  tasks: Task[];
  lang?: Language;
  onDeleteProject: (id: string) => void;
}

const ProjectsList: React.FC<ProjectsListProps> = ({ projects, tasks, lang = 'en' as Language, onDeleteProject }) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden animate-fade-in">
      <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50">
        <div>
           <h2 className="text-xl font-bold text-slate-900 flex items-center">
             <FolderOpen className="w-5 h-5 mr-2 text-blue-600" />
             {t(lang, 'projects')}
           </h2>
           <p className="text-sm text-slate-500 mt-1">Overview of all active and archival projects.</p>
        </div>
        <span className="text-sm font-medium text-slate-600 bg-white px-3 py-1 rounded-full border border-slate-200">
           {projects.length} Total
        </span>
      </div>
      
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-white border-b border-slate-200">
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">{t(lang, 'project')}</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">{t(lang, 'field')}</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">{t(lang, 'status')}</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">{t(lang, 'progress')}</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">{t(lang, 'dueDate')}</th>
              <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">{t(lang, 'actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {projects.map((project) => {
              const projectTasks = tasks.filter(t => t.projectId === project.id);
              const completed = projectTasks.filter(t => t.status === Status.DONE).length;
              const total = projectTasks.length;
              const progress = total > 0 ? Math.round((completed / total) * 100) : 0;

              return (
                <tr key={project.id} className="hover:bg-slate-50 transition-colors group cursor-pointer">
                  <td className="px-6 py-4">
                    <div className="flex items-center">
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white mr-4 shadow-sm" style={{ backgroundColor: project.color }}>
                         <span className="font-bold text-sm">{project.name.substring(0,2).toUpperCase()}</span>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">{project.name}</div>
                        <div className="text-xs text-slate-500 max-w-xs truncate mt-0.5">{project.description}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                     <span className="text-sm text-slate-600 bg-slate-100 px-2 py-1 rounded border border-slate-200">{project.field}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border
                      ${project.status === 'Active' ? 'bg-green-50 text-green-700 border-green-200' : 
                        project.status === 'Completed' ? 'bg-blue-50 text-blue-700 border-blue-200' : 
                        'bg-orange-50 text-orange-700 border-orange-200'}`}>
                      {project.status === 'On Hold' ? t(lang, 'onHold') : project.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="w-32">
                       <div className="flex justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700">{progress}%</span>
                          <span className="text-slate-400">{completed}/{total}</span>
                       </div>
                       <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                          <div 
                            className={`h-1.5 rounded-full transition-all duration-500 ${project.status === 'On Hold' ? 'bg-orange-400' : 'bg-blue-600'}`} 
                            style={{ width: `${progress}%` }}
                          ></div>
                       </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-slate-600 font-medium">
                    {format(project.endDate, 'MMM d, yyyy')}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button 
                      onClick={(e) => { e.stopPropagation(); onDeleteProject(project.id); }}
                      className="text-slate-400 hover:text-red-500 p-2 rounded-full hover:bg-red-50 transition-colors"
                      title={t(lang, 'delete')}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </td>
                </tr>
              );
            })}
            {projects.length === 0 && (
               <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                     No projects found. Create one to get started!
                  </td>
               </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default ProjectsList;