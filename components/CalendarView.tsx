import React, { useState } from 'react';
import { Project, Task, Language, User } from '../types';
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, format, isSameMonth, isSameDay, isToday } from '../constants';
import TaskDetailModal from './TaskDetailModal';

interface CalendarViewProps {
  tasks: Task[];
  projects: Project[];
  users: User[];
  lang: Language;
  onSaveTask: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onUpdateProject?: (project: Project) => void;
}

const CalendarView: React.FC<CalendarViewProps> = ({ tasks, projects, users, lang, onSaveTask, onDeleteTask, onUpdateProject }) => {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const today = new Date();
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const calendarDays = eachDayOfInterval({ start: startDate, end: endDate });

  const getDayTasks = (date: Date) => {
    return tasks.filter(task => 
      // Handle potentially undefined endDate
      (task.endDate && date >= task.startDate && date <= task.endDate) || 
      isSameDay(date, task.startDate) || 
      (task.endDate && isSameDay(date, task.endDate))
    );
  };

  const getProjectColor = (projectId: string) => {
    return projects.find(p => p.id === projectId)?.color || '#cbd5e1';
  };

  return (
    <>
      <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-slate-200">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center">
          <h2 className="text-xl font-bold text-slate-800">{format(today, 'MMMM yyyy')}</h2>
        </div>

        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
            <div key={day} className="py-2 text-center text-sm font-semibold text-slate-500">
              {day}
            </div>
          ))}
        </div>

        <div className="flex-1 grid grid-cols-7 auto-rows-fr">
          {calendarDays.map((day, dayIdx) => {
            const dayTasks = getDayTasks(day);
            
            return (
              <div 
                key={day.toISOString()} 
                className={`
                  min-h-[120px] border-b border-r border-slate-100 p-2 transition-colors hover:bg-slate-50
                  ${!isSameMonth(day, monthStart) ? 'bg-slate-50/50 text-slate-400' : 'bg-white'}
                  ${isToday(day) ? 'bg-blue-50/30' : ''}
                `}
              >
                <div className="flex justify-between items-start mb-1">
                  <span className={`
                    text-sm font-medium w-7 h-7 flex items-center justify-center rounded-full
                    ${isToday(day) ? 'bg-blue-600 text-white' : 'text-slate-700'}
                  `}>
                    {format(day, 'd')}
                  </span>
                </div>
                
                <div className="space-y-1 overflow-y-auto max-h-[100px] custom-scrollbar">
                  {dayTasks.map(task => {
                    const isStart = isSameDay(day, task.startDate);
                    const isEnd = task.endDate ? isSameDay(day, task.endDate) : isStart;
                    const isMiddle = !isStart && !isEnd;

                    return (
                      <div 
                        key={task.id}
                        onClick={() => setSelectedTask(task)}
                        className={`
                          text-xs px-1.5 py-0.5 rounded truncate cursor-pointer hover:brightness-110
                          ${isMiddle ? 'opacity-70' : ''}
                        `}
                        style={{ 
                          backgroundColor: getProjectColor(task.projectId),
                          color: '#fff',
                          marginLeft: isStart ? '0' : '-8px',
                          marginRight: isEnd ? '0' : '-8px',
                          borderRadius: isStart ? '4px 0 0 4px' : (isEnd ? '0 4px 4px 0' : '0')
                        }}
                        title={task.title}
                      >
                        {isStart || (day.getDay() === 0 && !isMiddle) ? task.title : '\u00A0'}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <TaskDetailModal 
        isOpen={!!selectedTask}
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        lang={lang}
        onSave={onSaveTask}
        onDelete={onDeleteTask}
        onUpdateProject={onUpdateProject}
        projects={projects}
        users={users}
      />
    </>
  );
};

export default CalendarView;