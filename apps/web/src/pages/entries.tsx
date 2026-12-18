import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api';
import { Chips, DataTable, Pager, SearchBox, usePaged, type Column } from '../components/kit';
import { useI18n } from '../i18n';
import { printReceipt } from '../print';
import { sendReceipt } from '../whatsapp';
import { Card, ErrorNote, Kg, Rs } from '../ui';
import { DepositForm, GrindOwnForm, IssueForm, PisaiForm, ReturnForm } from './forms';
import { useVoid } from './useVoid';

function CustomerEntry({ Form }: { Form: typeof DepositForm }) {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  // Changing the key gives an empty form for the next entry.
  const [round, setRound] = useState(0);
  return (
    <div className="mx-auto max-w-xl">
      <Form key={round} customerId={id} onDone={() => navigate(`/customers/${id}`)} onNew={() => setRound(round + 1)} />
    </div>
  );
}

export const DepositPage = () => <CustomerEntry Form={DepositForm} />;
export const IssuePage = () => <CustomerEntry Form={IssueForm} />;
export const ReturnPage = () => <CustomerEntry Form={ReturnForm} />;
export const GrindPage = () => <CustomerEntry Form={GrindOwnForm} />;

interface Job {
  id: number;
  receiptNo: string;
  customerLabel: string | null;
  customerName: string | null;
  fromWallet: boolean;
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
  const [status, setStatus] = useState<'all' | Job['status']>('all');
  const [text, setText] = useState('');
  const wanted = text.trim().toLowerCase();
  const found = (jobs.data ?? []).filter(
    (j) => (status === 'all' || j.status === status) && `${j.receiptNo} ${j.customerName ?? j.customerLabel ?? ''}`.toLowerCase().includes(wanted),
  );
  const paged = usePaged(found, 10, `${status}|${wanted}`);
  const small = 'rounded-lg border border-[#e0d5ba] bg-white px-2 py-1 text-sm hover:bg-[#fbf1d6]';
  const columns: Column<Job>[] = [
    { head: t('receipt'), cell: (job) => <span className="num">{job.receiptNo}</span> },
    { head: t('name'), cell: (job) => job.customerName ?? job.customerLabel },
    { head: t('netKg'), cell: (job) => <Kg value={job.netKg} /> },
    { head: t('fee'), cell: (job) => <strong><Rs value={job.fee} /></strong> },
    {
      head: '',
      cell: (job) => (
        <span className="flex flex-wrap justify-end gap-1">
          <button type="button" className={small} onClick={() => printReceipt('pisai', job.id)}>{t('printShort')}</button>
          <button type="button" className={small} onClick={() => void sendReceipt('pisai', job.id)}>{t('whatsapp')}</button>
          {job.status === 'active' && (
            <>
              <Link className={small} to={`/correct/pisai/${job.id}`}>{t('correct')}</Link>
              <button type="button" className={`${small} text-red-700`} onClick={() => voiding.ask('pisai', job.id)}>{t('voidEntry')}</button>
            </>
          )}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-xl">
        <PisaiForm key={round} onDone={() => navigate('/')} onNew={() => setRound(round + 1)} />
      </div>
      <ErrorNote error={voiding.error} />
      {!!jobs.data?.length && (
        <Card className="space-y-3">
          <h2 className="text-xl font-bold">{t('todaysJobs')}</h2>
          <div className="flex flex-wrap gap-2">
            <SearchBox value={text} onChange={setText} placeholder={t('searchReceipt')} />
            <Chips label={t('filter')} value={status} onChange={setStatus} options={[['all', t('allOnes')], ['active', t('activeOnes')], ['void', t('t_void')]]} />
          </div>
          <DataTable
            columns={columns}
            rows={paged.rows}
            rowKey={(job) => job.id}
            rowClass={(job) => (job.status === 'void' ? 'text-stone-400 line-through' : '')}
            empty={t('noMatch')}
          />
          <Pager paged={paged} />
        </Card>
      )}
    </div>
  );
}
