import React, { useState } from 'react';
import { Mail, Phone, MapPin, UserRound } from 'lucide-react';
import Modal from './ui/Modal';
import AccessRestrictedNotice from './ui/AccessRestrictedNotice';
import { useGetUserByIdQuery } from '../redux/features/members/membersApi';
import { usePermissions } from '../hooks/usePermissions';
import { useI18n } from '../i18n';
import { getApiErrorDisplayMessage } from '../utils/apiErrorMessages';

export default function MemberProfileModal({ memberId, onClose }: { memberId: string | null; onClose: () => void }) {
  const { hasPermission } = usePermissions();
  const { translate } = useI18n();
  const canView = hasPermission('user', 'view');
  const { currentData: member, isFetching, isError, error, refetch } = useGetUserByIdQuery(memberId ?? '', { skip: !memberId || !canView, refetchOnMountOrArgChange: true });
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const username = [member?.first_name, member?.last_name].filter(Boolean).join(' ').trim();
  const name = [member?.first_name, member?.last_name].filter(Boolean).join(' ') || translate('common.member');
  const notProvided = translate('memberProfile.notProvided');
  const phone = member?.phone || member?.mobile || '';
  const email = member?.email || '';
  const location = [member?.city, member?.country].filter(Boolean).join(', ');
  const fields = [
    { label: 'memberProfile.username', value: username, icon: UserRound, href: undefined },
    { label: 'memberProfile.email', value: email, icon: Mail, href: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${encodeURIComponent(email)}` : undefined },
    { label: 'memberProfile.phone', value: phone, icon: Phone, href: /^\+?[\d\s().-]{3,30}$/.test(phone) ? `tel:${phone.replace(/[^+\d]/g, '')}` : undefined },
    { label: 'memberProfile.location', value: location, icon: MapPin, href: undefined },
  ];
  if (!canView) return null;
  return <Modal isOpen={Boolean(memberId)} onClose={onClose} title={translate('memberProfile.title')} layout="sectioned" maxWidth="max-w-lg">
    {isError ? <div role="alert" className="space-y-3">{error && 'status' in error && error.status === 403 ? <AccessRestrictedNotice /> : <p className="text-sm text-slate-600">{getApiErrorDisplayMessage(error, translate)}</p>}<button type="button" disabled={isFetching} onClick={() => void refetch()} className="rounded-xl border px-4 py-2 text-sm font-bold">{translate('common.retry')}</button></div>
      : !member || member.id !== memberId ? <div role="status" className="space-y-4"><div className="mx-auto h-20 w-20 animate-pulse rounded-full bg-slate-100" /><p className="text-center text-sm text-slate-500">{translate('common.loading')}</p></div>
        : <div className="space-y-6">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xl font-bold text-slate-500">
              {member.avatar_url && failedAvatar !== member.avatar_url && /^https?:\/\//i.test(member.avatar_url) ? <img src={member.avatar_url} alt={name} className="h-full w-full object-cover" onError={() => setFailedAvatar(member.avatar_url)} /> : member.initials || [member.first_name, member.last_name].filter(Boolean).map(part => part![0]).join('').toUpperCase() || 'AC'}
            </div><div className="min-w-0"><h2 className="break-words text-xl font-bold text-slate-900">{name}</h2>{member.is_online && <p className="mt-1 flex items-center gap-2 text-sm text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" />{translate('memberProfile.online')}</p>}</div>
          </div>
          <dl className="divide-y divide-slate-100">{fields.map(({ label, value, icon: Icon, href }) => <div key={label} className="flex gap-3 py-4"><Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" /><div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{translate(label)}</dt><dd className="mt-1 break-words text-sm text-slate-800">{href ? <a className="hover:underline focus-visible:outline-2 focus-visible:outline-primary" href={href}>{value}</a> : value || notProvided}</dd></div></div>)}</dl>
        </div>}
  </Modal>;
}
