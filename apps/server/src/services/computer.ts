import type { ComputerFeatures, HatstandApi } from '@hatstand/contract/api';

export type ComputerService = Pick<HatstandApi, 'computerFeatures'>;

export const createComputerService = (read: () => ComputerFeatures): ComputerService => ({ computerFeatures: async () => read() });
