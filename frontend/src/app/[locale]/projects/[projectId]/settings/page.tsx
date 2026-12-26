import { getTranslations } from 'next-intl/server';
import SettingsPage from './SettingsPage';
import { LocaleCodeType } from '@/types/locale';
import { ProjectDialogMessages } from '@/types/project';
import { SettingsMessages } from '@/types/settings';
import { BRAND } from '@/config/brand';

export async function generateMetadata({ params }: { params: Promise<{ locale: LocaleCodeType }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'Settings' });
  return {
    title: `${t('project_management')} | ${BRAND.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: { params: Promise<{ projectId: string; locale: string }> }) {
  const { projectId, locale } = await params;
  const t = await getTranslations('Settings');
  const messages: SettingsMessages = {
    projectManagement: t('project_management'),
    projectName: t('project_name'),
    projectKey: t('project_key'),
    projectDetail: t('project_detail'),
    projectOwner: t('project_owner'),
    projectDetails: t('project_details'),
    projectSaved: t('project_saved'),
    save: t('save'),
    cancel: t('cancel'),
    areYouSureLeave: t('are_you_sure_leave'),
    public: t('public'),
    publicity: t('publicity'),
    private: t('private'),
    archiveProject: t('archive_project'),
    archive: t('archive'),
    close: t('close'),
    archiveQuestion: t.raw('archive_question'),
    archiveExplained: t('archive_explained'),
    tagManagement: t('tag_management'),
    tagCases: t.raw('tag_cases'),
    tagName: t('tag_name'),
    addTag: t('add_tag'),
    noTagsAvailable: t('no_tags_available'),
    editTag: t('edit_tag'),
    deleteTag: t('delete_tag'),
    areYouSureDeleteTag: t('are_you_sure_delete_tag'),
    tagCreated: t('tag_created'),
    tagUpdated: t('tag_updated'),
    tagDeleted: t('tag_deleted'),
    tagErrorEmpty: t('tag_error_empty'),
    tagErrorMinLength: t('tag_error_min_length'),
    tagErrorMaxLength: t('tag_error_max_length'),
    tagErrorCreate: t('tag_error_create'),
    tagErrorUpdate: t('tag_error_update'),
    tagErrorDelete: t('tag_error_delete'),
  };

  const pt = await getTranslations('ProjectDialog');
  const projectDialogMessages: ProjectDialogMessages = {
    project: pt('project'),
    projectName: pt('project_name'),
    projectKey: pt('project_key'),
    keyHint: pt('key_hint'),
    keyRule: pt('key_rule'),
    tooLong: pt('too_long'),
    keyLocked: pt('key_locked'),
    projectDetail: pt('project_detail'),
    public: pt('public'),
    private: pt('private'),
    ifYouMakePublic: pt('if_you_make_public'),
    close: pt('close'),
    create: pt('create'),
    update: pt('update'),
    pleaseEnter: pt('please_enter'),
  };

  return (
    <>
      <SettingsPage
        projectId={projectId}
        messages={messages}
        projectDialogMessages={projectDialogMessages}
        locale={locale}
      />
    </>
  );
}
