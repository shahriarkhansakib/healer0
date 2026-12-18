import { create } from 'zustand';

export type PsychologistSortOption = 'visited' | 'rating' | 'experience' | 'fee' | 'available' | 'name';

interface PsychologistFilterState {
  searchQuery: string;
  specialization: string;
  availableToday: boolean;
  sortBy: PsychologistSortOption;
  setSearchQuery: (searchQuery: string) => void;
  setSpecialization: (specialization: string) => void;
  setAvailableToday: (availableToday: boolean) => void;
  setSortBy: (sortBy: PsychologistSortOption) => void;
  reset: () => void;
}

export const usePsychologistFilterStore = create<PsychologistFilterState>((set) => ({
  searchQuery: '',
  specialization: 'all',
  availableToday: false,
  sortBy: 'visited',
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSpecialization: (specialization) => set({ specialization }),
  setAvailableToday: (availableToday) => set({ availableToday }),
  setSortBy: (sortBy) => set({ sortBy }),
  reset: () =>
    set({
      searchQuery: '',
      specialization: 'all',
      availableToday: false,
      sortBy: 'visited',
    }),
}));
