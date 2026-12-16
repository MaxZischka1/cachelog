import { loadPlanPrices } from '../../core/planPrices';
import { useStoreQuery } from '../store';

export const usePlanPrices = () => useStoreQuery(loadPlanPrices, [], { ignoreLog: true });
