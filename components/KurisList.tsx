import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from './Button';
import { Input } from './Input';
import { Plus, Edit2, Trash2, X, DollarSign, Calendar, Clock, Briefcase, UserPlus, Check, Bot, ShieldCheck, Loader2 } from 'lucide-react';
import { Kuri, User } from '../types';
import { KURIS_STORAGE_KEY, USERS_STORAGE_KEY, API_BASE_URL } from '../constants';

interface KurisListProps {
  currentUser: User;
}

const PAGE_LIMIT = 15;

export const KurisList: React.FC<KurisListProps> = ({ currentUser }) => {
  const isAdmin = currentUser.role === 'admin';

  // Kuri State
  const [kuris, setKuris] = useState<Kuri[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalKuris, setTotalKuris] = useState(0);

  // Sentinel ref for intersection observer
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Users State (for selection)
  const [users, setUsers] = useState<User[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKuri, setEditingKuri] = useState<Kuri | null>(null);

  // Member Selection State
  const [showMemberSelector, setShowMemberSelector] = useState(false);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);

  // Dummy User Creation State inside Kuri Form
  const [isDummyModalOpen, setIsDummyModalOpen] = useState(false);
  const [dummyName, setDummyName] = useState('');

  // Form State
  const [formData, setFormData] = useState<Partial<Kuri>>({
    name: '',
    monthlyAmount: 0,
    status: 'pending',
    type: 'new',
    description: '',
    duration: '',
    startDate: '',
    kuriTakenDate: '',
    memberIds: [],
    adminId: ''
  });

  const fetchData = async (page = 1, append = false) => {
    if (append) {
      setIsLoadingMore(true);
    } else {
      setIsLoading(true);
    }

    try {
      // Users don't need pagination here — just fetch all for member selection
      const usersPromise = users.length === 0 ? fetch(`${API_BASE_URL}/users?limit=1000`) : Promise.resolve(null);

      const kurisUrl = isAdmin
        ? `${API_BASE_URL}/kuris?page=${page}&limit=${PAGE_LIMIT}`
        : `${API_BASE_URL}/kuris?userId=${currentUser.id}&page=${page}&limit=${PAGE_LIMIT}`;

      const kurisRes = await fetch(kurisUrl);
      if (kurisRes.ok) {
        const json = await kurisRes.json();
        const newKuris: Kuri[] = json.data ?? json;
        const pagination = json.pagination;

        setKuris(prev => append ? [...prev, ...newKuris] : newKuris);
        if (pagination) {
          setHasMore(pagination.hasMore);
          setTotalKuris(pagination.total);
          setCurrentPage(pagination.page);
        }
      }

      if (usersPromise) {
        const usersRes = await usersPromise;
        if (usersRes && usersRes.ok) {
          const usersJson = await usersRes.json();
          setUsers(usersJson.data ?? usersJson);
        }
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  };

  // Load more when sentinel becomes visible
  const loadMore = useCallback(() => {
    if (!isLoadingMore && hasMore) {
      fetchData(currentPage + 1, true);
    }
  }, [isLoadingMore, hasMore, currentPage]);

  // Setup intersection observer for infinite scroll
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore]);

  useEffect(() => {
    fetchData(1, false);
  }, []);

  const generateUniqueCode = () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const numbers = '0123456789';
    let code = '#';
    for (let i = 0; i < 3; i++) code += letters.charAt(Math.floor(Math.random() * letters.length));
    for (let i = 0; i < 3; i++) code += numbers.charAt(Math.floor(Math.random() * numbers.length));
    return code;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleOpenCreate = () => {
    setEditingKuri(null);
    setFormData({
      name: '',
      monthlyAmount: 0,
      status: isAdmin ? 'active' : 'pending', // Admins auto-approve, members go to pending
      type: 'new',
      description: '',
      duration: '',
      startDate: new Date().toISOString().split('T')[0],
      kuriTakenDate: '',
      memberIds: [],
      adminId: isAdmin ? '' : currentUser.id // If member creates, they are default admin
    });
    // If not admin, add themselves as member by default?
    setSelectedMembers(isAdmin ? [] : [currentUser.id]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (kuri: Kuri) => {
    setEditingKuri(kuri);
    setFormData(kuri);
    setSelectedMembers(kuri.memberIds);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this Kuri?')) {
      try {
  
        await fetch(`${API_BASE_URL}/kuris/${id}`, { method: 'DELETE' });
        setKuris(prev => prev.filter(k => k.id !== id));
      } catch (error) {
        console.error('Failed to delete kuri:', error);
      }
    }
  };

  const toggleMemberSelection = (userId: string) => {
    setSelectedMembers(prev => {
      const isRemoving = prev.includes(userId);
      const newMembers = isRemoving
        ? prev.filter(id => id !== userId)
        : [...prev, userId];

      return newMembers;
    });
  };

  const createDummyUser = async () => {
    if (!dummyName) return;

    const newDummy = {
      name: dummyName,
      email: `${dummyName.toLowerCase().replace(/\s/g, '')}@dummy.local`,
      password: Math.random().toString(36).substring(7), // Random password for dummy
      role: 'member',
      isDummy: true
    };

    try {

      const response = await fetch(`${API_BASE_URL}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newDummy)
      });

      if (response.ok) {
        const createdUser = await response.json();
        setUsers(prev => [createdUser, ...prev]);
        setSelectedMembers(prev => [...prev, createdUser.id]);
        setDummyName('');
        setIsDummyModalOpen(false);
      } else {
        console.error('Failed to create dummy user');
      }
    } catch (error) {
      console.error('Error creating dummy user:', error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    // Enforce status logic if not admin
    let finalStatus = formData.status;
    if (!isAdmin) {
      finalStatus = 'pending';
    }

    const kuriData = {
      ...formData,
      monthlyAmount: Number(formData.monthlyAmount),
      status: finalStatus,
      memberIds: selectedMembers,
      adminId: formData.adminId || (isAdmin ? currentUser.id : currentUser.id), // Default to creator if empty
      createdBy: editingKuri?.createdBy || currentUser.id
    };

    try {

      if (editingKuri) {
        const response = await fetch(`${API_BASE_URL}/kuris/${editingKuri.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(kuriData)
        });

        if (response.ok) {
          const updatedKuri = await response.json();
          setKuris(prev => prev.map(k => k.id === editingKuri.id ? updatedKuri : k));
        }
      } else {
        const response = await fetch(`${API_BASE_URL}/kuris`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(kuriData)
        });

        if (response.ok) {
          const newKuri = await response.json();
          setKuris(prev => [newKuri, ...prev]);
        }
      }
      setIsModalOpen(false);
    } catch (error) {
      console.error('Failed to save kuri:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Kuris</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage chit funds and savings schemes.
            {!isLoading && totalKuris > 0 && (
              <span className="ml-1 text-slate-400">({kuris.length} of {totalKuris})</span>
            )}
          </p>
        </div>
        <Button onClick={handleOpenCreate}>
          <Plus className="w-4 h-4 mr-2" />
          Create Kuri
        </Button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-12 flex flex-col items-center justify-center text-slate-400">
            <Loader2 className="h-8 w-8 animate-spin mb-3" />
            <p className="text-sm">Loading kuris...</p>
          </div>
        ) : kuris.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto h-12 w-12 text-slate-400 bg-slate-50 rounded-full flex items-center justify-center mb-4">
              <Briefcase className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-medium text-slate-900">No Kuris found</h3>
            <p className="mt-1 text-sm text-slate-500">Create a new Kuri scheme to get started.</p>
            <div className="mt-6">
              <Button onClick={handleOpenCreate}>
                <Plus className="w-4 h-4 mr-2" />
                Create Kuri
              </Button>
            </div>
          </div>
        ) : (<>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Manager</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Members</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="relative px-6 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {kuris.map((kuri) => {
                  const adminUser = users.find(u => u.id === kuri.adminId);
                  // Permission Check: Can this user edit?
                  const canEdit = isAdmin || kuri.adminId === currentUser.id || kuri.createdBy === currentUser.id;

                  return (
                    <tr key={kuri.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-slate-900">{kuri.name}</div>
                        <div className="flex flex-col gap-0.5">
                          <div className="text-xs text-slate-500">{kuri.duration} duration</div>
                          {kuri.startDate && (
                            <div className="text-xs text-slate-400">Starts: {kuri.startDate}</div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {adminUser ? (
                          <div className="flex items-center">
                            <img src={adminUser.avatar} alt="" className="w-6 h-6 rounded-full mr-2" />
                            <div className="flex flex-col">
                              <span className="text-sm font-medium text-slate-700">{adminUser.name}</span>
                              <span className="text-xs text-slate-500">{adminUser.uniqueCode}</span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-slate-400 italic">Not Assigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-bold text-slate-700">${kuri.monthlyAmount}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-blue-100 text-blue-800 capitalize">
                          {kuri.type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                        {kuri.memberIds.length} members
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium capitalize
                          ${kuri.status === 'active' ? 'bg-emerald-100 text-emerald-800' :
                            kuri.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                              'bg-slate-100 text-slate-800'}
                        `}>
                          {kuri.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-2">
                          <button onClick={() => window.location.hash = `/kuris/${kuri.id}`} className="p-1 text-slate-600 hover:text-slate-900 bg-slate-50 rounded" title="View Details">
                            <Briefcase className="w-4 h-4" />
                          </button>
                          {canEdit && (
                            <>
                              <button onClick={() => handleOpenEdit(kuri)} className="p-1 text-indigo-600 hover:text-indigo-900 bg-indigo-50 rounded" title="Edit">
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDelete(kuri.id)} className="p-1 text-red-600 hover:text-red-900 bg-red-50 rounded" title="Delete">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}


              </tbody>
            </table>
          </div>

          {/* Infinite scroll sentinel */}
          <div ref={sentinelRef} className="h-1" />

          {/* Load more indicator */}
          {isLoadingMore && (
            <div className="flex justify-center items-center py-4 border-t border-slate-100">
              <Loader2 className="h-5 w-5 animate-spin text-slate-400 mr-2" />
              <span className="text-sm text-slate-400">Loading more...</span>
            </div>
          )}

          {/* End of list indicator */}
          {!hasMore && kuris.length > 0 && (
            <div className="py-4 text-center border-t border-slate-100">
              <p className="text-xs text-slate-400">
                Showing all {totalKuris} kuri{totalKuris !== 1 ? 's' : ''}
              </p>
            </div>
          )}
        </>)}
      </div>

      {/* Kuri Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:p-0">
            <div className="fixed inset-0 bg-slate-900 bg-opacity-50 transition-opacity backdrop-blur-sm" onClick={() => setIsModalOpen(false)}></div>

            <div className="inline-block align-bottom bg-white rounded-2xl text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-3xl w-full">
              <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
                <h3 className="text-lg font-bold text-slate-900">{editingKuri ? 'Edit Kuri' : 'Create New Kuri'}</h3>
                <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex flex-col md:flex-row">
                <div className="flex-1 p-6 space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Input label="Kuri Name" name="name" required value={formData.name} onChange={handleInputChange} placeholder="e.g. Gold Saving Scheme 2024" />
                    </div>
                    <Input label="Monthly Amount" name="monthlyAmount" type="number" icon={DollarSign} required value={formData.monthlyAmount} onChange={handleInputChange} />
                    <Input label="Status" name="status" as="select" value={formData.status} onChange={handleInputChange} disabled={!isAdmin}>
                      <option value="pending">Pending</option>
                      <option value="active">Active</option>
                      <option value="completed">Completed</option>
                      <option value="rejected">Rejected</option>
                    </Input>
                    <Input label="Type" name="type" as="select" value={formData.type} onChange={handleInputChange}>
                      <option value="new">New Scheme</option>
                      <option value="existing">Existing Scheme</option>
                    </Input>
                    <Input label="Duration" name="duration" icon={Clock} value={formData.duration} onChange={handleInputChange} placeholder="e.g. 12 Months" />
                    <Input label="Start Date" name="startDate" type="date" icon={Calendar} value={formData.startDate} onChange={handleInputChange} />

                    {/* Admin Selector - Only Visible to Admin */}
                    {isAdmin && (
                      <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Kuri Admin (Manager)
                        </label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                            <ShieldCheck className="h-5 w-5 text-slate-400" />
                          </div>
                          <select
                            name="adminId"
                            value={formData.adminId}
                            onChange={handleInputChange}
                            className="block w-full pl-10 pr-3 py-2.5 rounded-lg border border-slate-300 shadow-sm sm:text-sm bg-white focus:ring-indigo-500 focus:border-indigo-500"
                          >
                            <option value="">Select a Manager</option>
                            {users.filter(u => !u.isDummy).map(user => (
                              <option key={user.id} value={user.id}>
                                {user.name} ({user.uniqueCode})
                              </option>
                            ))}
                          </select>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">Assign a manager.</p>
                      </div>
                    )}

                    <div className="sm:col-span-2">
                      <Input label="Kuri Taken Day (1–31)" name="kuriTakenDate" type="number" icon={Calendar} value={formData.kuriTakenDate} onChange={handleInputChange} min={1} max={31} placeholder="e.g. 10" />
                      <p className="mt-1 text-xs text-slate-500">Day of the month the pot is collected (same day every month)</p>
                    </div>
                    <div className="sm:col-span-2">
                      <Input label="Description" name="description" as="textarea" rows={3} value={formData.description} onChange={handleInputChange} />
                    </div>
                  </div>
                </div>

                {/* Members Sidebar inside Modal */}
                <div className="w-full md:w-80 bg-slate-50 border-l border-slate-100 flex flex-col h-[600px] md:h-auto">
                  <div className="p-4 border-b border-slate-200 flex justify-between items-center">
                    <h4 className="font-medium text-slate-900">Members ({selectedMembers.length})</h4>
                    <button
                      type="button"
                      onClick={() => setShowMemberSelector(true)}
                      className="text-xs flex items-center text-indigo-600 font-medium hover:text-indigo-800"
                    >
                      <UserPlus className="w-3 h-3 mr-1" /> Add
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {selectedMembers.length === 0 ? (
                      <p className="text-sm text-slate-500 text-center py-4">No members added yet.</p>
                    ) : (
                      selectedMembers.map(memberId => {
                        // Try to find the user, or create a placeholder for dummy users
                        let user = users.find(u => u.id === memberId) || (memberId === currentUser.id ? currentUser : null);

                        // If user not found, create a placeholder dummy user object
                        if (!user) {
                          user = {
                            id: memberId,
                            name: `Member ${memberId.substring(0, 8)}`,
                            email: `placeholder_${memberId}@dummy.local`,
                            role: 'member' as const,
                            status: 'inactive' as const,
                            lastLogin: 'Never',
                            avatar: `https://ui-avatars.com/api/?name=Placeholder&background=94a3b8&color=fff`,
                            uniqueCode: '#PENDING',
                            isDummy: true
                          };
                        }

                        return (
                          <div key={memberId} className={`flex items-center bg-white p-2 rounded-lg shadow-sm border ${user.isDummy ? 'border-dashed border-amber-200 bg-amber-50/30' : 'border-slate-200'
                            }`}>
                            <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />
                            <div className="ml-3 flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-medium text-slate-900 truncate">{user.name}</p>
                                {user.isDummy && (
                                  <Bot className="w-3 h-3 text-amber-600 flex-shrink-0" title="Placeholder User" />
                                )}
                                {formData.adminId === memberId && (
                                  <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-100 text-indigo-800">
                                    Manager
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 truncate">{user.uniqueCode}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleMemberSelection(memberId)}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                  <div className="p-4 border-t border-slate-200">
                    <Button type="submit" className="w-full">
                      {editingKuri ? 'Save Changes' : 'Create Kuri'}
                    </Button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Member Selector Modal */}
      {showMemberSelector && (
        <div className="fixed inset-0 z-[60] overflow-y-auto">
          <div className="flex items-center justify-center min-h-screen px-4 text-center">
            <div className="fixed inset-0 bg-slate-900 bg-opacity-50 backdrop-blur-sm" onClick={() => setShowMemberSelector(false)}></div>
            <div className="inline-block bg-white rounded-xl shadow-xl transform transition-all max-w-md w-full overflow-hidden text-left">
              <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                <h4 className="font-bold text-slate-900">Select Members</h4>
                <button onClick={() => setShowMemberSelector(false)}><X className="w-5 h-5 text-slate-400" /></button>
              </div>

              <div className="p-4 max-h-96 overflow-y-auto space-y-2">
                <button
                  type="button"
                  onClick={() => setIsDummyModalOpen(true)}
                  className="w-full flex items-center justify-center p-3 border-2 border-dashed border-indigo-200 rounded-lg text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300 transition-colors"
                >
                  <Plus className="w-4 h-4 mr-2" /> Create & Add Dummy Member
                </button>

                {/* Include Current User in List so they can add themselves if not there */}
                {!users.find(u => u.id === currentUser.id) && (
                  <div
                    onClick={() => toggleMemberSelection(currentUser.id)}
                    className={`flex items-center p-3 rounded-lg border cursor-pointer transition-all ${selectedMembers.includes(currentUser.id)
                      ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500'
                      : 'border-slate-200 hover:bg-slate-50'
                      }`}
                  >
                    <div className="relative">
                      <img src={currentUser.avatar} alt="" className="w-8 h-8 rounded-full" />
                    </div>
                    <div className="ml-3 flex-1">
                      <p className="text-sm font-medium text-slate-900">{currentUser.name} (Me)</p>
                      <p className="text-xs text-slate-500">{currentUser.uniqueCode}</p>
                    </div>
                    {selectedMembers.includes(currentUser.id) && <Check className="w-5 h-5 text-indigo-600" />}
                  </div>
                )}

                {users.map(user => (
                  <div
                    key={user.id}
                    onClick={() => toggleMemberSelection(user.id)}
                    className={`flex items-center p-3 rounded-lg border cursor-pointer transition-all ${selectedMembers.includes(user.id)
                      ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500'
                      : 'border-slate-200 hover:bg-slate-50'
                      }`}
                  >
                    <div className="relative">
                      <img src={user.avatar} alt="" className="w-8 h-8 rounded-full" />
                      {user.isDummy && <div className="absolute -bottom-1 -right-1 bg-amber-100 rounded-full p-0.5"><Bot className="w-3 h-3 text-amber-600" /></div>}
                    </div>
                    <div className="ml-3 flex-1">
                      <p className="text-sm font-medium text-slate-900">{user.name}</p>
                      <p className="text-xs text-slate-500">{user.uniqueCode}</p>
                    </div>
                    {selectedMembers.includes(user.id) && <Check className="w-5 h-5 text-indigo-600" />}
                  </div>
                ))}
              </div>
              <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                <Button onClick={() => setShowMemberSelector(false)}>Done</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Dummy Member Modal */}
      {isDummyModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center px-4">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setIsDummyModalOpen(false)}></div>
          <div className="bg-white rounded-xl p-6 shadow-2xl w-full max-w-sm relative z-10">
            <h4 className="text-lg font-bold mb-4">Create Dummy Member</h4>
            <p className="text-sm text-slate-500 mb-4">This will create a placeholder user account with a unique code.</p>
            <Input
              label="Member Name"
              value={dummyName}
              onChange={(e) => setDummyName(e.target.value)}
              autoFocus
            />
            <div className="flex gap-2 mt-6">
              <Button onClick={createDummyUser} disabled={!dummyName} className="flex-1">Create & Add</Button>
              <Button onClick={() => setIsDummyModalOpen(false)} variant="secondary">Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};