import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export function useCampPopulation({ personnelIds, employeeVersion, enabled }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['employees-active'] });
        queryClient.invalidateQueries({ queryKey: ['camp-stays'] });
      }, 1500);
    };
    const stopEmployees = base44.entities.Employee.subscribe(refresh);
    const stopStays = base44.entities.ComoCampStay.subscribe(refresh);
    return () => { clearTimeout(timer); stopEmployees(); stopStays(); };
  }, [queryClient]);
  return useQuery({
    queryKey: ['camp-stays', 'population', employeeVersion, personnelIds],
    queryFn: async () => {
      const response = await base44.functions.invoke('getCampPopulation', { personnelIds });
      return response.data;
    },
    enabled,
    staleTime: 60000,
  });
}