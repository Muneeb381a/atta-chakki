import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { Card, ErrorNote, Field, Line, Rs } from '../ui';
import { CloseDay, useDayReport } from './CloseDay';

interface Register {
  date: string;
  total: string;
  entries: { id: number; createdAt: string; source: 'safai_fee' | 'issue_cash' | 'pisai' | 'void'; amount: string; receiptNo: string | null }[];
}

export function Cash() {
  const { t } = useI18n();
  const [date, setDate] = useState(''); // empty = today
  const register = useQuery({
    queryKey: ['cash', date],
    queryFn: () => api<Register>(date ? `/cash/today?date=${date}` : '/cash/today'),
  });
  const data = register.data;
  const day = useDayReport(date).data;

  return (
    <div className="space-y-4">
      <div className="max-w-60">
        <Field type="date" label={t('date')} value={date || (data?.date ?? '')} onChange={(e) => setDate(e.target.value)} />
      </div>
      <ErrorNote error={register.error} />
      {data && (
        <Card className="overflow-x-auto">
          <Line label={t('cashTotal')} strong><Rs value={data.total} /></Line>
          {data.entries.length === 0 ? (
            <p className="text-stone-500">{t('noCash')}</p>
          ) : (
            <table className="mt-2 w-full">
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id} className="border-t border-stone-100">
                    <td className="p-1">
                      <span className="num">
                        {new Date(e.createdAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="p-1"><span className="num">{e.receiptNo}</span></td>
                    <td className="p-1">{t(`c_${e.source}`)}</td>
                    <td className="p-1 text-end font-semibold"><Rs value={e.amount} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
      {day && <CloseDay report={day} />}
    </div>
  );
}
