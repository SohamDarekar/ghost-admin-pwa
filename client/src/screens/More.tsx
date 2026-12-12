import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, LogOut, Settings, Tag, Tags } from 'lucide-react';
import { ghost } from '../api/client';
import { useMe, useSite } from '../api/hooks';
import { Header, SiteBadge } from '../components/layout';
import { useConfirm, useToast } from '../components/feedback';
import { Avatar, Group, Row } from '../components/ui';
import { usePublicSite } from '../lib/siteUrl';

export function More() {
  const { data: site } = useSite();
  const publicSite = usePublicSite();
  const { data: me } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const toast = useToast();

  const signOut = async () => {
    const ok = await confirm({ title: 'Sign out?', body: 'Drafts saved on this phone stay here until you sign back in.', confirmLabel: 'Sign out' });
    if (!ok) return;
    try {
      await ghost('/session/', { method: 'DELETE', silent401: true });
    } catch {
      /* session may already be gone */
    }
    qc.clear();
    toast.success('Signed out');
    navigate('/login', { replace: true });
  };

  return (
    <>
      <Header title="More" large />
      <div className="content stack">
        <SiteBadge />
        {me && (
          <Group>
            <Row
              to={`/settings/staff/${me.slug}`}
              icon={<Avatar name={me.name} src={me.profile_image} size={32} />}
              label={me.name}
              detail={me.roles?.[0]?.name}
            />
          </Group>
        )}
        <Group>
          <Row to="/tags" icon={<Tags size={22} />} label="Tags" />
          <Row to="/members/labels" icon={<Tag size={22} />} label="Member labels" />
          <Row to="/settings" icon={<Settings size={22} />} label="Settings" />
          {publicSite.url && <Row to={publicSite.url} external icon={<ExternalLink size={22} />} label="View site" />}
        </Group>
        <Group>
          <Row onClick={signOut} icon={<LogOut size={22} />} label="Sign out" danger chevron={false} />
        </Group>
        {site && <p className="muted center small-print">Ghost {site.version}</p>}
      </div>
    </>
  );
}
