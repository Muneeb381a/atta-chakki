import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { useI18n } from '../i18n';
import { printReceipt } from '../print';
import { sendReceipt } from '../whatsapp';
import { Card, ErrorNote, Kg, Rs } from '../ui';
import { DepositForm, IssueForm, PisaiForm, ReturnForm } from './forms';
import { useVoid } from './useVoid';

function CustomerEntry({ Form }: { Form: typeof DepositForm }) {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  // Changing the key gives an empty form for the next entry.
  const [round, setRound] = useState(0);
  return <Form key={round} customerId={id} onDone={() => navigate(`/customers/${id}`)} onNew={() => setRound(round + 1)} />;
}

export const DepositPage = () => <CustomerEntry Form={DepositForm} />;
export const IssuePage = () => <CustomerEntry Form={IssueForm} />;
export const ReturnPage = () => <CustomerEntry Form={ReturnForm} />;

interface Job {
  id: number;
  receiptNo: string;
  customerLabel: string | null;
  netKg: string;
  fee: string;
  status: 'active' | 'void';
}

export function PisaiPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [round, setRound] = useState(0);
  const jobs = useQuery({ queryKey: ['pisai'], queryFn: () => api<Job[]>('/pisai') });
  const voiding = useVoid();

  return (
    <div className="space-y-4">
      <PisaiForm key={round} onDone={() => navigate('/')} onNew={() => setRound(round + 1)} />
      <ErrorNote error={voiding.error} />
      {!!jobs.data?.length && (
        <Card className="overflow-x-auto">
          <h2 className="mb-2 text-xl font-bold">{t('todaysJobs')}</h2>
          <table className="w-full">
            <tbody>
              {jobs.data.map((job) => (
                <tr key={job.id} className={`border-t border-stone-100 ${job.status === 'void' ? 'text-stone-400 line-through' : ''}`}>
                  <td className="p-1"><span className="num">{job.receiptNo}</span></td>
                  <td className="p-1">{job.customerLabel}</td>
                  <td className="p-1"><Kg value={job.netKg} /></td>
                  <td className="p-1"><Rs value={job.fee} /></td>
                  <td className="p-1 text-end whitespace-nowrap">
                    <button type="button" className="me-3 underline" onClick={() => printReceipt('pisai', job.id)}>
                      {t('printShort')}
                    </button>
                    <button type="button" className="me-3 underline" onClick={() => void sendReceipt('pisai', job.id)}>
                      {t('whatsapp')}
                    </button>
                    {job.status === 'active' && (
                      <>
                        <Link className="me-3 underline" to={`/correct/pisai/${job.id}`}>{t('correct')}</Link>
                        <button type="button" className="text-red-700 underline" onClick={() => voiding.ask('pisai', job.id)}>
                          {t('voidEntry')}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
