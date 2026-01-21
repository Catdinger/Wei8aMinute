import React, { useState } from 'react';
import { LayoutDashboard, Calendar, BarChart2, Users, Languages, ChevronLeft, ChevronRight, Table, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { ViewMode, Language } from '../types';
import { t } from '../translations';
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, format, isSameMonth, isSameDay, addMonths, subMonths } from '../constants';

interface SidebarProps {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  lang: Language;
  onToggleLang: () => void;
}

const MiniCalendar = ({ collapsed }: { collapsed: boolean }) => {
  const [currentDate, setCurrentDate] = React.useState(new Date());
  
  if (collapsed) return null;

  const daysInMonth = React.useMemo(() => {
    const start = startOfMonth(currentDate);
    const end = endOfMonth(currentDate);
    return eachDayOfInterval({ start: startOfWeek(start), end: endOfWeek(end) });
  }, [currentDate]);

  const weekDays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));

  return (
    <div className="p-4 bg-slate-50 rounded-xl border border-slate-100 mx-4 mt-auto mb-4 animate-fade-in">
      {/* Header */}
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-sm font-semibold text-slate-700">{format(currentDate, 'MMM yyyy')}</h3>
        <div className="flex space-x-1">
           <button onClick={prevMonth} className="p-1 hover:bg-slate-200 rounded text-slate-500"><ChevronLeft className="w-3 h-3" /></button>
           <button onClick={nextMonth} className="p-1 hover:bg-slate-200 rounded text-slate-500"><ChevronRight className="w-3 h-3" /></button>
        </div>
      </div>
      {/* Days Header */}
      <div className="grid grid-cols-7 mb-2">
        {weekDays.map(d => <div key={d} className="text-center text-[10px] text-slate-400 font-medium">{d}</div>)}
      </div>
      {/* Grid */}
      <div className="grid grid-cols-7 gap-y-2">
        {daysInMonth.map((day, i) => {
           const isCurrentMonth = isSameMonth(day, currentDate);
           const isTodayDate = isSameDay(day, new Date());
           return (
             <div key={i} className={`text-center text-[10px] w-6 h-6 flex items-center justify-center rounded-full mx-auto cursor-default
               ${!isCurrentMonth ? 'text-slate-300' : 'text-slate-600'}
               ${isTodayDate ? 'bg-blue-600 text-white font-bold shadow-sm' : 'hover:bg-slate-200'}
             `}>
               {format(day, 'd')}
             </div>
           )
        })}
      </div>
    </div>
  )
}

const Sidebar: React.FC<SidebarProps> = ({ currentView, onViewChange, lang, onToggleLang }) => {
  const [collapsed, setCollapsed] = useState(false);

  const navItemClass = (view: ViewMode) => `
    flex items-center w-full px-3 py-2.5 mb-1.5 text-sm font-medium transition-all rounded-lg group relative
    ${currentView === view 
      ? 'bg-blue-50 text-blue-700 shadow-sm' 
      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}
    ${collapsed ? 'justify-center' : ''}
  `;

  return (
    <div 
      className={`flex flex-col h-screen bg-white border-r border-slate-200 flex-shrink-0 transition-all duration-300 ease-in-out ${collapsed ? 'w-20' : 'w-64'}`}
    >
      {/* Logo Area */}
      <div className={`flex items-center h-16 border-b border-slate-100 ${collapsed ? 'justify-center px-0' : 'px-6'}`}>
        <div className="relative flex items-center justify-center">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="w-8 h-8 rounded-lg shadow-sm flex-shrink-0">
            <defs>
                <linearGradient id="bg-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="1" />
                <stop offset="100%" stopColor="#1d4ed8" stopOpacity="1" />
                </linearGradient>
            </defs>
            <rect width="512" height="512" rx="128" fill="url(#bg-gradient)" />
            <path d="M110 160 L180 360 L256 200 L332 360 L402 160" 
                    fill="none" 
                    stroke="white" 
                    strokeWidth="56" 
                    strokeLinecap="round" 
                    strokeLinejoin="round" />
            <circle cx="110" cy="160" r="28" fill="white" />
            <circle cx="402" cy="160" r="28" fill="white" />
            <circle cx="256" cy="200" r="28" fill="white" />
            <circle cx="180" cy="360" r="28" fill="white" />
            <circle cx="332" cy="360" r="28" fill="white" />
            </svg>
            {!collapsed && <span className="ml-3 text-lg font-bold text-slate-800 tracking-tight whitespace-nowrap overflow-hidden">Wei8aMinute</span>}
        </div>
      </div>

      {/* Nav Items */}
      <div className="flex-1 px-3 py-6 overflow-y-auto flex flex-col custom-scrollbar">
        <button className={navItemClass('dashboard')} onClick={() => onViewChange('dashboard')} title={collapsed ? t(lang, 'dashboard') : ''}>
          <LayoutDashboard className={`w-5 h-5 ${collapsed ? '' : 'mr-3'}`} />
          {!collapsed && <span>{t(lang, 'dashboard')}</span>}
        </button>
        
        <button className={navItemClass('projects_spreadsheet')} onClick={() => onViewChange('projects_spreadsheet')} title={collapsed ? t(lang, 'projects') : ''}>
          <Table className={`w-5 h-5 ${collapsed ? '' : 'mr-3'}`} />
          {!collapsed && <span>{t(lang, 'projects')}</span>}
        </button>

        <button className={navItemClass('gantt')} onClick={() => onViewChange('gantt')} title={collapsed ? t(lang, 'gantt') : ''}>
          <BarChart2 className={`w-5 h-5 ${collapsed ? '' : 'mr-3'}`} />
          {!collapsed && <span>{t(lang, 'gantt')}</span>}
        </button>
        
        <button className={navItemClass('calendar')} onClick={() => onViewChange('calendar')} title={collapsed ? t(lang, 'calendar') : ''}>
          <Calendar className={`w-5 h-5 ${collapsed ? '' : 'mr-3'}`} />
          {!collapsed && <span>{t(lang, 'calendar')}</span>}
        </button>
        
        <button className={navItemClass('staff')} onClick={() => onViewChange('staff')} title={collapsed ? t(lang, 'staff') : ''}>
          <Users className={`w-5 h-5 ${collapsed ? '' : 'mr-3'}`} />
          {!collapsed && <span>{t(lang, 'staff')}</span>}
        </button>

        {/* Spacer */}
        <div className="flex-1"></div>

        <MiniCalendar collapsed={collapsed} />
      </div>

      {/* Footer / Toggle */}
      <div className="p-3 border-t border-slate-100 flex flex-col gap-2">
        <button 
          onClick={onToggleLang}
          className={`flex items-center justify-center w-full py-2 text-xs font-medium text-slate-500 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors ${collapsed ? 'px-0' : 'px-4'}`}
          title="Switch Language"
        >
          <Languages className={`w-4 h-4 ${collapsed ? '' : 'mr-2'}`} />
          {!collapsed && (lang === 'en' ? '中文' : 'English')}
        </button>

        <button 
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center justify-center w-full py-2 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
            title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
            {collapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;