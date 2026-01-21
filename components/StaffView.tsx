
import React, { useState, useRef } from 'react';
import { User, Language, Task } from '../types';
import { t } from '../translations';
import { Mail, Shield, User as UserIcon, Plus, Pencil, Trash2, CheckSquare, Square, Trash, Folder, GripVertical } from 'lucide-react';
import StaffModal from './StaffModal';

interface StaffViewProps {
  users: User[];
  tasks: Task[]; // Need tasks to count
  lang: Language;
  onAddUser: (user: User) => void;
  onUpdateUser: (user: User) => void;
  onDeleteUser: (id: string) => void;
  onReorderUsers?: (users: User[]) => void;
}

const StaffView: React.FC<StaffViewProps> = ({ users, tasks, lang, onAddUser, onUpdateUser, onDeleteUser, onReorderUsers }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [draggedUserId, setDraggedUserId] = useState<string | null>(null);

  const handleEdit = (user: User) => {
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setSelectedUser(null);
    setIsModalOpen(true);
  };

  const handleClose = () => {
    setIsModalOpen(false);
    setSelectedUser(null);
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    onDeleteUser(id);
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
        newSelected.delete(id);
        setSelectedIds(newSelected);
    }
  };

  const handleBatchDelete = () => {
    if (window.confirm(`Are you sure you want to delete ${selectedIds.size} staff members?`)) {
      selectedIds.forEach(id => onDeleteUser(id));
      setSelectedIds(new Set());
    }
  };

  const handleSave = (user: User) => {
    if (selectedUser) {
      onUpdateUser(user);
    } else {
      onAddUser(user);
    }
  };

  const toggleSelect = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === users.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(users.map(u => u.id)));
    }
  };

  const getProjectCount = (userId: string) => {
      return tasks.filter(t => t.assignee?.id === userId).length;
  };

  // Drag and Drop Handlers
  const handleDragStart = (e: React.DragEvent, userId: string) => {
    setDraggedUserId(userId);
    e.dataTransfer.effectAllowed = 'move';
    // Create a ghost image if needed, or rely on browser default
  };

  const handleDragOver = (e: React.DragEvent, targetUserId: string) => {
    e.preventDefault(); // Necessary to allow dropping
    if (!draggedUserId || draggedUserId === targetUserId || !onReorderUsers) return;

    const dragIndex = users.findIndex(u => u.id === draggedUserId);
    const hoverIndex = users.findIndex(u => u.id === targetUserId);

    if (dragIndex < 0 || hoverIndex < 0) return;

    const newUsers = [...users];
    const [draggedItem] = newUsers.splice(dragIndex, 1);
    newUsers.splice(hoverIndex, 0, draggedItem);

    onReorderUsers(newUsers);
  };

  const handleDragEnd = () => {
    setDraggedUserId(null);
  };

  return (
    <div className="space-y-6 animate-fade-in relative">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t(lang, 'staff')}</h1>
          <p className="text-slate-500">Manage your team members and roles.</p>
        </div>
        <div className="flex space-x-3">
            {selectedIds.size > 0 && (
                <button
                onClick={handleBatchDelete}
                className="px-4 py-2 bg-red-100 text-red-700 font-medium rounded-lg hover:bg-red-200 transition-colors flex items-center shadow-sm"
                >
                <Trash className="w-4 h-4 mr-2" />
                Delete Selected ({selectedIds.size})
                </button>
            )}
            <button 
            onClick={handleAdd}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center shadow-sm"
            >
            <Plus className="w-5 h-5 mr-2" />
            Add Staff
            </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {users.length > 0 ? (
          <table className="w-full text-left">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="w-10 pl-4"></th> 
                <th className="px-4 py-4 w-12 text-center">
                    <button onClick={toggleSelectAll} className="text-slate-400 hover:text-slate-600">
                        {selectedIds.size === users.length && users.length > 0 ? (
                            <CheckSquare className="w-5 h-5 text-blue-600" />
                        ) : (
                            <Square className="w-5 h-5" />
                        )}
                    </button>
                </th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Work ID</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">Name</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">{t(lang, 'role')}</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">{t(lang, 'email')}</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">{t(lang, 'projectCount')}</th>
                <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">{t(lang, 'actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr 
                    key={user.id} 
                    className={`hover:bg-slate-50 transition-colors group ${selectedIds.has(user.id) ? 'bg-blue-50/50' : ''}`}
                    draggable={!!onReorderUsers}
                    onDragStart={(e) => handleDragStart(e, user.id)}
                    onDragOver={(e) => handleDragOver(e, user.id)}
                    onDragEnd={handleDragEnd}
                >
                  <td className="pl-4 cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500">
                     <GripVertical className="w-4 h-4" />
                  </td>
                  <td className="px-4 py-4 text-center">
                    <button onClick={() => toggleSelect(user.id)} className="text-slate-400 hover:text-slate-600">
                        {selectedIds.has(user.id) ? (
                            <CheckSquare className="w-5 h-5 text-blue-600" />
                        ) : (
                            <Square className="w-5 h-5" />
                        )}
                    </button>
                  </td>
                  <td className="px-6 py-4 text-sm font-mono text-slate-500">
                    {user.workId || '-'}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-3">
                      <img src={user.avatarUrl} alt={user.name} className="w-10 h-10 rounded-full border border-slate-200" />
                      <span className="font-medium text-slate-900">{user.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center text-slate-600 text-sm">
                      <Shield className="w-4 h-4 mr-2 text-slate-400" />
                      {user.role}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center text-slate-600 text-sm">
                      <Mail className="w-4 h-4 mr-2 text-slate-400" />
                      {user.email}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                     <div className="flex items-center text-slate-600 text-sm">
                        <Folder className="w-4 h-4 mr-2 text-slate-400" />
                        {getProjectCount(user.id)}
                     </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex justify-end space-x-2">
                      <button 
                        type="button"
                        onClick={() => handleEdit(user)}
                        className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded cursor-pointer transition-colors"
                        title="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button 
                        type="button"
                        onClick={(e) => handleDelete(e, user.id)}
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer transition-colors"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="p-12 text-center text-slate-500">
             <UserIcon className="w-12 h-12 mx-auto text-slate-300 mb-4" />
             <p className="text-lg font-medium text-slate-700">No staff members found</p>
             <p className="text-sm">Try adjusting your search or add a new member.</p>
          </div>
        )}
      </div>

      <StaffModal 
        isOpen={isModalOpen} 
        onClose={handleClose} 
        onSave={handleSave} 
        user={selectedUser} 
      />
    </div>
  );
};

export default StaffView;
