import { create } from "zustand";

type UiState = {
  sidebarOpen: boolean;
  hoveredTerritoryId: string | null;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setHoveredTerritoryId: (id: string | null) => void;
};

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: false,
  hoveredTerritoryId: null,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setHoveredTerritoryId: (id) => set({ hoveredTerritoryId: id }),
}));
