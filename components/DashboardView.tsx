import React, { useState, useMemo } from 'react';
import { Project, Task, Status, Priority, Language } from '../types';
import { 
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LineChart, Line, Area, ComposedChart
} from 'recharts';
import { CheckCircle2, Clock, AlertCircle, PlayCircle, PauseCircle, Star, Layers, Box } from 'lucide-react';
import { t } from '../translations';
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfYear, endOfYear, format, isWithinInterval, subDays, differenceInDays } from '../constants';
import { COLORS } from '../constants';

interface DashboardViewProps {
  projects: Project[];
  tasks: Task[];
  lang: Language;
}

const StatCard: React.FC<{ title: string; value: number; icon: React.ReactNode; colorClass: string }> = ({ title, value, icon, colorClass }) => (
  <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 flex items-start justify-between transition-transform hover:scale-[1.02]">
    <div>
      <p className="text-sm font-medium text-slate-500 mb-1">{title}</p>
      <h3 className="text-2xl font-bold text-slate-900">{value}</h3>
    </div>
    <div className={`p-3 rounded-lg ${colorClass}`}>
      {icon}
    </div>
  </div>
);

const DashboardView: React.FC<DashboardViewProps> = ({ projects, tasks, lang }) => {
  const [velocityTimeframe, setVelocityTimeframe] = useState<'week' | 'month' | 'year'>('month');
  const [resourceMode, setResourceMode] = useState<'projects' | 'parts'>('projects');

  const completedTasks = tasks.filter(t => t.status === Status.DONE).length;
  const inProgressTasks = tasks.filter(t => t.status === Status.IN_PROGRESS).length;
  const onHoldTasks = tasks.filter(t => t.status === Status.ON_HOLD).length;
  const overdueTasks = tasks.filter(t => t.endDate && t.endDate < new Date() && t.status !== Status.DONE).length;
  const starredTasks = tasks.filter(t => t.isStarred);

  // Status Data for Pie Chart
  const statusData = [
    { name: t(lang, 'inProgress'), value: inProgressTasks, color: '#3b82f6' }, // Blue
    { name: t(lang, 'onHold'), value: onHoldTasks, color: '#f59e0b' }, // Amber
    { name: t(lang, 'done'), value: completedTasks, color: '#10b981' }, // Emerald
    { name: t(lang, 'canceled'), value: tasks.filter(t => t.status === Status.CANCELED).length, color: '#94a3b8' }, // Slate
  ].filter(item => item.value > 0);

  // Priority Data for Pie Chart
  const priorityData = [
    { name: t(lang, 'high'), value: tasks.filter(t => t.priority === Priority.HIGH).length, color: '#f97316' }, // Orange
    { name: t(lang, 'medium'), value: tasks.filter(t => t.priority === Priority.MEDIUM).length, color: '#3b82f6' }, // Blue
    { name: t(lang, 'low'), value: tasks.filter(t => t.priority === Priority.LOW).length, color: '#64748b' }, // Slate
  ].filter(item => item.value > 0);

  // 1. Resource Load Balance Data
  const resourceData = useMemo(() => {
     const assigneeCounts: Record<string, number> = {};
     tasks.forEach(task => {
         // Using 'assignee.name' as key, be aware of undefined assignee
        if (task.status === Status.IN_PROGRESS && task.assignee) {
           const name = task.assignee.name;
           if (!assigneeCounts[name]) assigneeCounts[name] = 0;

           if (resourceMode === 'projects') {
             assigneeCounts[name] += 1;
           } else {
             // Parts Mode: Calculate total parts
             if (task.parts && task.parts.length > 0) {
               const partsSum = task.parts.reduce((sum, part) => sum + (part.quantity || 1), 0);
               assigneeCounts[name] += partsSum;
             } else {
               // Default to 1 if no parts defined (project represents 1 unit of work)
               assigneeCounts[name] += 1;
             }
           }
        }
     });
     return Object.entries(assigneeCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count); // Sort by count descending
  }, [tasks, resourceMode]);

  // 2. Velocity Trend Data
  const velocityData = useMemo(() => {
    const today = new Date();
    let periods = [];
    let formatStr = '';

    if (velocityTimeframe === 'week') {
       // Last 8 weeks
       for(let i=7; i>=0; i--) {
          const d = subDays(today, i * 7);
          const start = startOfWeek(d);
          const end = endOfWeek(d);
          periods.push({ start, end, label: `W${format(d, 'w')}` });
       }
    } else if (velocityTimeframe === 'month') {
       // Last 6 months
       for(let i=5; i>=0; i--) {
          const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
          const start = startOfMonth(d);
          const end = endOfMonth(d);
          periods.push({ start, end, label: format(d, 'MMM') });
       }
    } else {
       // Last 4 years (or simply active years, here hardcoded to generic recent years logic)
       for(let i=3; i>=0; i--) {
          const d = new Date(today.getFullYear() - i, 0, 1);
          const start = startOfYear(d);
          const end = endOfYear(d);
          periods.push({ start, end, label: format(d, 'yyyy') });
       }
    }

    return periods.map(p => {
        const created = tasks.filter(t => isWithinInterval(t.startDate, { start: p.start, end: p.end })).length;
        const done = tasks.filter(t => t.status === Status.DONE && t.endDate && isWithinInterval(t.endDate, { start: p.start, end: p.end })).length;
        return { name: p.label, created, done };
    });
  }, [tasks, velocityTimeframe]);

  // 3. Bottleneck Analysis (Phase Distribution)
  const bottleneckData = useMemo(() => {
     const phaseCounts: Record<string, number> = {};
     tasks.forEach(task => {
         // Count active or stuck tasks
         if (task.status !== Status.DONE && task.status !== Status.CANCELED) {
             const phase = task.phase || 'Unspecified';
             phaseCounts[phase] = (phaseCounts[phase] || 0) + 1;
         }
     });
     return Object.entries(phaseCounts)
        .map(([name, value]) => ({ name, value }))
        .sort((a,b) => b.value - a.value); // Sort descending
  }, [tasks]);

  // 4. Business Insight (Fields)
  const businessData = useMemo(() => {
      const fieldCounts: Record<string, number> = {};
      tasks.forEach(task => {
          const proj = projects.find(p => p.id === task.projectId);
          if (proj) {
              const field = proj.field || 'General';
              fieldCounts[field] = (fieldCounts[field] || 0) + 1;
          }
      });
      return Object.entries(fieldCounts)
        .map(([name, value], idx) => ({ name, value, color: COLORS[idx % COLORS.length] }));
  }, [tasks, projects]);

  // 5. Project Age Histogram
  const ageData = useMemo(() => {
     const buckets = { '0-7': 0, '8-30': 0, '31-90': 0, '90+': 0 };
     const today = new Date();
     
     tasks.forEach(task => {
        if (task.status !== Status.DONE && task.status !== Status.CANCELED) {
            const age = differenceInDays(today, task.startDate);
            if (age <= 7) buckets['0-7']++;
            else if (age <= 30) buckets['8-30']++;
            else if (age <= 90) buckets['31-90']++;
            else buckets['90+']++;
        }
     });
     return Object.entries(buckets).map(([name, count]) => ({ name: `${name} ${t(lang, 'days')}`, count }));
  }, [tasks, lang]);


  return (
    <div className="space-y-6 animate-fade-in pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t(lang, 'dashboard')}</h1>
          <p className="text-slate-500">{t(lang, 'welcomeBack')}</p>
        </div>
        <div className="text-sm text-slate-500 bg-white px-3 py-1 rounded-full border border-slate-200 shadow-sm">
          {new Date().toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard 
          title={t(lang, 'totalProjects')}
          value={projects.length} 
          icon={<FolderKanbanIcon className="w-5 h-5 text-indigo-600" />} 
          colorClass="bg-indigo-50" 
        />
        <StatCard 
          title={t(lang, 'tasksInProgress')}
          value={inProgressTasks} 
          icon={<PlayCircle className="w-5 h-5 text-blue-600" />} 
          colorClass="bg-blue-50" 
        />
        <StatCard 
          title={t(lang, 'onHold')}
          value={onHoldTasks} 
          icon={<PauseCircle className="w-5 h-5 text-orange-600" />} 
          colorClass="bg-orange-50" 
        />
        <StatCard 
          title={t(lang, 'completedTasks')}
          value={completedTasks} 
          icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} 
          colorClass="bg-emerald-50" 
        />
        <StatCard 
          title={t(lang, 'overdueTasks')}
          value={overdueTasks} 
          icon={<AlertCircle className="w-5 h-5 text-red-600" />} 
          colorClass="bg-red-50" 
        />
      </div>

      {/* Row 2: Status & Priority Pie Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col min-w-0">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t(lang, 'taskStatusDist')}</h3>
          <div className="h-80 w-full" style={{ minHeight: '320px' }}>
            <ResponsiveContainer width="100%" height="100%" debounce={50}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="55%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ value, percent }) => `${value} (${(percent * 100).toFixed(0)}%)`}
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Legend verticalAlign="bottom" height={36} iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 flex flex-col min-w-0">
          <h3 className="text-lg font-semibold text-slate-900 mb-4">{t(lang, 'tasksByPriority')}</h3>
          <div className="h-80 w-full" style={{ minHeight: '320px' }}>
            <ResponsiveContainer width="100%" height="100%" debounce={50}>
              <PieChart>
                <Pie
                  data={priorityData}
                  cx="50%"
                  cy="55%"
                  innerRadius={50}
                  outerRadius={70}
                  paddingAngle={2}
                  dataKey="value"
                  label={({ value, percent }) => `${value} (${(percent * 100).toFixed(0)}%)`}
                >
                  {priorityData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                <Legend verticalAlign="bottom" height={36} iconType="circle" />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Velocity Trend */}
      <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 min-w-0">
         <div className="flex justify-between items-center mb-4">
             <h3 className="text-lg font-semibold text-slate-900">{t(lang, 'velocityTrend')}</h3>
             <div className="flex bg-slate-100 rounded-lg p-1">
                 {(['week', 'month', 'year'] as const).map(p => (
                     <button
                        key={p}
                        onClick={() => setVelocityTimeframe(p)}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${velocityTimeframe === p ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-900'}`}
                     >
                         {t(lang, p)}
                     </button>
                 ))}
             </div>
         </div>
         <div className="h-72 w-full" style={{ minHeight: '288px' }}>
            <ResponsiveContainer width="100%" height="100%" debounce={50}>
                <ComposedChart data={velocityData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                    <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
                    <Legend iconType="circle" />
                    <Bar dataKey="created" name={t(lang, 'created')} fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={30} />
                    <Line type="monotone" dataKey="done" name={t(lang, 'done')} stroke="#10b981" strokeWidth={3} dot={{ r: 4 }} />
                </ComposedChart>
            </ResponsiveContainer>
         </div>
      </div>

      {/* Row 4: Resource Load & Business Insight */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Resource Load (Scrollable Vertical Bars) */}
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 min-w-0 flex flex-col">
              <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold text-slate-900">{t(lang, 'resourceLoad')}</h3>
                  <div className="flex bg-slate-100 rounded-lg p-1">
                     <button
                        onClick={() => setResourceMode('projects')}
                        className={`flex items-center px-3 py-1 text-xs font-medium rounded-md transition-colors ${resourceMode === 'projects' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-900'}`}
                        title={t(lang, 'projectCount')}
                     >
                         <Layers className="w-3 h-3 mr-1.5" />
                         {lang === 'en' ? 'Projects' : '项目'}
                     </button>
                     <button
                        onClick={() => setResourceMode('parts')}
                        className={`flex items-center px-3 py-1 text-xs font-medium rounded-md transition-colors ${resourceMode === 'parts' ? 'bg-white shadow text-purple-600' : 'text-slate-500 hover:text-slate-900'}`}
                        title={t(lang, 'partCount')}
                     >
                         <Box className="w-3 h-3 mr-1.5" />
                         {lang === 'en' ? 'Parts' : '零件'}
                     </button>
                  </div>
              </div>
              
              <div className="w-full overflow-x-auto custom-scrollbar pb-4">
                 <div style={{ width: resourceData.length > 5 ? `${resourceData.length * 80}px` : '100%', minWidth: '100%', height: '256px' }}>
                    <ResponsiveContainer width="100%" height="100%" debounce={50}>
                        <BarChart data={resourceData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} interval={0} height={40} tickMargin={10} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                            <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                            <Bar 
                                dataKey="count" 
                                name={resourceMode === 'projects' ? (lang === 'en' ? 'Active Projects' : '活跃项目') : (lang === 'en' ? 'Total Parts' : '零件总数')} 
                                fill={resourceMode === 'projects' ? '#3b82f6' : '#8b5cf6'} 
                                radius={[4, 4, 0, 0]} 
                                barSize={32} 
                            />
                        </BarChart>
                    </ResponsiveContainer>
                 </div>
              </div>
          </div>

          {/* Business Insight (By Field) */}
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 min-w-0">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">{t(lang, 'businessInsight')}</h3>
              <div className="h-64 w-full" style={{ minHeight: '256px' }}>
                <ResponsiveContainer width="100%" height="100%" debounce={50}>
                    <PieChart>
                        <Pie
                            data={businessData}
                            cx="50%"
                            cy="50%"
                            innerRadius={40}
                            outerRadius={80}
                            paddingAngle={2}
                            dataKey="value"
                            label={({name, percent}) => `${name} ${(percent * 100).toFixed(0)}%`}
                            labelLine={false}
                        >
                            {businessData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                    </PieChart>
                </ResponsiveContainer>
              </div>
          </div>
      </div>

      {/* Row 5: Bottleneck & Age */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Bottleneck Analysis (Scrollable Vertical Bars) */}
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 min-w-0 flex flex-col">
             <h3 className="text-lg font-semibold text-slate-900 mb-4">{t(lang, 'bottleneckAnalysis')}</h3>
             <div className="w-full overflow-x-auto custom-scrollbar pb-4">
                <div style={{ width: bottleneckData.length > 5 ? `${bottleneckData.length * 80}px` : '100%', minWidth: '100%', height: '256px' }}>
                   <ResponsiveContainer width="100%" height="100%" debounce={50}>
                      <BarChart data={bottleneckData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                         <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                         <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} interval={0} height={40} tickMargin={10} />
                         <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} allowDecimals={false} />
                         <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                         <Bar dataKey="value" name="Projects Stuck" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={40} />
                      </BarChart>
                   </ResponsiveContainer>
                </div>
             </div>
          </div>

          {/* Project Age Histogram */}
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-100 min-w-0">
             <h3 className="text-lg font-semibold text-slate-900 mb-4">{t(lang, 'projectAge')}</h3>
             <div className="h-64 w-full" style={{ minHeight: '256px' }}>
                <ResponsiveContainer width="100%" height="100%" debounce={50}>
                   <BarChart data={ageData} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                      <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                      <Bar dataKey="count" name="Projects" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={40} />
                   </BarChart>
                </ResponsiveContainer>
             </div>
          </div>
      </div>

      {/* Started (Starred) Projects */}
      {starredTasks.length > 0 && (
         <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-yellow-50/50">
               <h3 className="text-lg font-semibold text-slate-900 flex items-center">
                  <Star className="w-5 h-5 mr-2 text-yellow-500 fill-yellow-500" />
                  {t(lang, 'starredProjects')}
               </h3>
               <span className="text-xs text-slate-500">{starredTasks.length} Projects</span>
            </div>
            <div className="divide-y divide-slate-100">
               {starredTasks.map(task => (
                  <div key={task.id} className="px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                     <div className="flex items-center space-x-3">
                        <div className={`w-2.5 h-2.5 rounded-full ${task.status === Status.IN_PROGRESS ? 'bg-blue-500' : 'bg-slate-300'}`} />
                        <div>
                           <p className="text-sm font-medium text-slate-900">{task.title}</p>
                           <p className="text-xs text-slate-500">{projects.find(p => p.id === task.projectId)?.name || 'Unknown Program'}</p>
                        </div>
                     </div>
                     <div className="flex items-center space-x-6">
                        <span className={`text-xs px-2 py-1 rounded-full ${
                           task.priority === Priority.HIGH ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'
                        }`}>
                           {task.priority}
                        </span>
                        <span className="text-xs text-slate-500 flex items-center w-24 justify-end">
                           <Clock className="w-3 h-3 mr-1.5" />
                           {task.endDate ? format(task.endDate, 'yyyy-MM-dd') : 'N/A'}
                        </span>
                        <div className="w-6">
                           {task.assignee && (
                              <img src={task.assignee.avatarUrl} alt={task.assignee.name} className="w-6 h-6 rounded-full border border-white shadow-sm" title={task.assignee.name} />
                           )}
                        </div>
                     </div>
                  </div>
               ))}
            </div>
         </div>
      )}

      {/* Urgent Activity / Tasks List */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="text-lg font-semibold text-slate-900">{t(lang, 'urgentTasks')}</h3>
          <span className="text-xs text-slate-500">Top 5 High Priority</span>
        </div>
        <div className="divide-y divide-slate-100">
          {tasks
            .filter(t => t.priority === Priority.HIGH)
            .filter(t => t.status !== Status.DONE)
            .slice(0, 5)
            .map(task => (
              <div key={task.id} className="px-6 py-4 flex items-center justify-between hover:bg-slate-50 transition-colors">
                <div className="flex items-center space-x-3">
                  <div className={`w-2.5 h-2.5 rounded-full bg-orange-500`} />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{task.title}</p>
                    <p className="text-xs text-slate-500">{projects.find(p => p.id === task.projectId)?.name || 'Unknown Program'}</p>
                  </div>
                </div>
                <div className="flex items-center space-x-6">
                  <span className={`text-xs px-2 py-1 rounded-full ${
                    task.status === Status.IN_PROGRESS ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {task.status}
                  </span>
                  <span className="text-xs text-slate-500 flex items-center w-24 justify-end">
                    <Clock className="w-3 h-3 mr-1.5" />
                    {task.endDate ? format(task.endDate, 'yyyy-MM-dd') : 'N/A'}
                  </span>
                  <div className="w-6">
                    {task.assignee && (
                      <img src={task.assignee.avatarUrl} alt={task.assignee.name} className="w-6 h-6 rounded-full border border-white shadow-sm" title={task.assignee.name} />
                    )}
                  </div>
                </div>
              </div>
            ))}
            {tasks.filter(t => t.priority === Priority.HIGH).length === 0 && (
              <div className="p-8 text-center text-slate-500 text-sm">
                No urgent projects at the moment.
              </div>
            )}
        </div>
      </div>
    </div>
  );
};

// Helper Icon for StatCard
const FolderKanbanIcon = ({ className }: { className: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <path d="M9 3v18" />
    <path d="M15 3v18" />
    <path d="M9 9h6" />
    <path d="M9 15h6" />
  </svg>
);

export default DashboardView;