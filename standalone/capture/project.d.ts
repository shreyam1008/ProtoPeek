export type Measurement = {
  origin: string;
  method: string;
  status: number;
  sent?: number;
  received?: number;
  ms?: number;
};
export function project(record: unknown): Measurement | undefined;
