export interface HistoryPoint {
  timestamp: number;
  occupancy: number;
  dwellTime: number;
  inCount: number;
  outCount: number;
}

export interface Store {
  id: string;
  name: string;
  occupancy: number;
  dwellTime: number;
  emaIn: number;
}

export interface Region {
  id: string;
  name: string;
  occupancy: number;
  dwellTime: number;
  emaIn: number;
  emaOcc: number;
  history?: HistoryPoint[];
  stores?: Store[];
}

export interface SystemStats {
  [regionId: string]: HistoryPoint[];
}
