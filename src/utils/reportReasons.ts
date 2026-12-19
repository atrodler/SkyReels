/*
 * What can be reported and why: the same categories and reasons Bluesky's app
 * offers, i.e. AT Protocol's `tools.ozone.report.defs#reason…` types. Moderation
 * services (labelers) that only know the older `com.atproto.moderation.defs`
 * reasons get the matching old one (`legacy`).
 */

export type ReportSubjectKind = 'post' | 'account' | 'message' | 'list' | 'feed';

export interface ReportReason {
    /** AT Protocol reason type, sent as `reasonType`. */
    type: string;
    label: string;
    caption: string;
}

export interface ReportCategory {
    id: string;
    label: string;
    caption: string;
    icon: string;
    /** The older reason type for services that don't list the new ones. */
    legacy: string;
    reasons: ReportReason[];
}

const OZ = 'tools.ozone.report.defs#';
const OLD = 'com.atproto.moderation.defs#';

export const REPORT_CATEGORIES: ReportCategory[] = [
    {
        id: 'misleading', label: 'Misleading', caption: 'Spam or other inauthentic behavior or deception', icon: 'TriangleAlert', legacy: `${OLD}reasonMisleading`,
        reasons: [
            { type: `${OZ}reasonMisleadingSpam`, label: 'Spam', caption: 'Excessive mentions or replies' },
            { type: `${OZ}reasonMisleadingScam`, label: 'Scam', caption: 'Fraud, phishing or other deceptive practices' },
            { type: `${OZ}reasonMisleadingImpersonation`, label: 'Impersonation', caption: 'Pretending to be someone else' },
            { type: `${OZ}reasonMisleadingBot`, label: 'Fake account or bot', caption: 'Automated or inauthentic account' },
            { type: `${OZ}reasonMisleadingElections`, label: 'Election misinformation', caption: 'False information about elections' },
            { type: `${OZ}reasonMisleadingOther`, label: 'Other', caption: 'Other misleading content' },
        ],
    },
    {
        id: 'sexual', label: 'Adult content', caption: 'Unlabeled, abusive, or non-consensual adult content', icon: 'EyeOff', legacy: `${OLD}reasonSexual`,
        reasons: [
            { type: `${OZ}reasonSexualUnlabeled`, label: 'Unlabeled adult content', caption: 'Nudity or sexual content without a label' },
            { type: `${OZ}reasonSexualAbuseContent`, label: 'Adult sexual abuse content', caption: 'Content showing sexual abuse' },
            { type: `${OZ}reasonSexualNCII`, label: 'Non-consensual intimate imagery', caption: 'Shared without the person’s consent' },
            { type: `${OZ}reasonSexualDeepfake`, label: 'Deepfake adult content', caption: 'Fake sexual images of a real person' },
            { type: `${OZ}reasonSexualAnimal`, label: 'Animal sexual abuse', caption: 'Sexual content involving animals' },
            { type: `${OZ}reasonSexualOther`, label: 'Other', caption: 'Other sexual content' },
        ],
    },
    {
        id: 'harassment', label: 'Harassment or hate', caption: 'Abusive or discriminatory behavior', icon: 'MessageCircleWarning', legacy: `${OLD}reasonRude`,
        reasons: [
            { type: `${OZ}reasonHarassmentTroll`, label: 'Trolling', caption: 'Disruptive or provocative behavior' },
            { type: `${OZ}reasonHarassmentTargeted`, label: 'Targeted harassment', caption: 'Harassing a specific person or group' },
            { type: `${OZ}reasonHarassmentHateSpeech`, label: 'Hate speech', caption: 'Attacks on identity, like race, religion or gender' },
            { type: `${OZ}reasonHarassmentDoxxing`, label: 'Doxxing', caption: 'Sharing someone’s private information' },
            { type: `${OZ}reasonHarassmentOther`, label: 'Other', caption: 'Other harassing or hateful content' },
        ],
    },
    {
        id: 'violence', label: 'Violence', caption: 'Violent or threatening content', icon: 'Swords', legacy: `${OLD}reasonViolation`,
        reasons: [
            { type: `${OZ}reasonViolenceThreats`, label: 'Threats or incitement', caption: 'Threatening or calling for violence' },
            { type: `${OZ}reasonViolenceGraphicContent`, label: 'Graphic violent content', caption: 'Gore or graphic injury' },
            { type: `${OZ}reasonViolenceGlorification`, label: 'Glorification of violence', caption: 'Praising violent acts or their authors' },
            { type: `${OZ}reasonViolenceExtremistContent`, label: 'Extremist content', caption: 'Promoting violent extremism or terrorism' },
            { type: `${OZ}reasonViolenceTrafficking`, label: 'Human trafficking', caption: 'Exploiting or selling people' },
            { type: `${OZ}reasonViolenceAnimal`, label: 'Animal welfare', caption: 'Harming or abusing animals' },
            { type: `${OZ}reasonViolenceOther`, label: 'Other', caption: 'Other violent content' },
        ],
    },
    {
        id: 'childSafety', label: 'Child safety', caption: 'Harming or endangering minors', icon: 'Baby', legacy: `${OLD}reasonViolation`,
        reasons: [
            { type: `${OZ}reasonChildSafetyCSAM`, label: 'Child sexual abuse material', caption: 'Sexual content involving minors' },
            { type: `${OZ}reasonChildSafetyGroom`, label: 'Grooming or predatory behavior', caption: 'An adult trying to exploit a minor' },
            { type: `${OZ}reasonChildSafetyPrivacy`, label: 'Privacy violation of a minor', caption: 'Sharing a minor’s private information' },
            { type: `${OZ}reasonChildSafetyHarassment`, label: 'Minor harassment or bullying', caption: 'Harassing or bullying a minor' },
            { type: `${OZ}reasonChildSafetyOther`, label: 'Other', caption: 'Other child safety issue' },
        ],
    },
    {
        id: 'selfHarm', label: 'Self-harm or dangerous behaviors', caption: 'Harmful or high-risk activities', icon: 'HeartCrack', legacy: `${OLD}reasonViolation`,
        reasons: [
            { type: `${OZ}reasonSelfHarmContent`, label: 'Content promoting self-harm', caption: 'Encouraging suicide or self-injury' },
            { type: `${OZ}reasonSelfHarmED`, label: 'Eating disorders', caption: 'Promoting disordered eating' },
            { type: `${OZ}reasonSelfHarmStunts`, label: 'Dangerous challenges or activities', caption: 'Stunts that could hurt someone' },
            { type: `${OZ}reasonSelfHarmSubstances`, label: 'Dangerous substances or drug abuse', caption: 'Promoting drug or substance abuse' },
            { type: `${OZ}reasonSelfHarmOther`, label: 'Other', caption: 'Other dangerous content' },
        ],
    },
    {
        id: 'rules', label: 'Breaking site rules', caption: 'Banned activities or security violations', icon: 'ShieldAlert', legacy: `${OLD}reasonViolation`,
        reasons: [
            { type: `${OZ}reasonRuleSiteSecurity`, label: 'Hacking or system attacks', caption: 'Attacks on accounts or on the service' },
            { type: `${OZ}reasonRuleProhibitedSales`, label: 'Selling prohibited items', caption: 'Promoting or selling banned goods' },
            { type: `${OZ}reasonRuleBanEvasion`, label: 'Ban evasion', caption: 'A new account to get around a ban' },
            { type: `${OZ}reasonRuleOther`, label: 'Other', caption: 'Other rule violation' },
        ],
    },
    // "Other" has no second list: its reason is the category itself.
    { id: 'other', label: 'Other', caption: 'An issue not included in these options', icon: 'Ellipsis', legacy: `${OLD}reasonOther`, reasons: [] },
];

export const OTHER_REASON: ReportReason = { type: `${OZ}reasonOther`, label: 'Other', caption: 'An issue not included in these options' };

/** The labeler's subject type for what is reported (`app.bsky.labeler.defs` subjectTypes). */
const labelerSubjectType = (kind: ReportSubjectKind) => kind === 'account' ? 'account' : kind === 'message' ? 'chat' : 'record';

/**
 * The reason type to send to a moderation service: the new one when it lists
 * it (or lists none, like Bluesky's own), otherwise the category's older one.
 */
export const reasonForService = (reason: ReportReason, category: ReportCategory, serviceReasonTypes?: string[]) => {
    if (!serviceReasonTypes || serviceReasonTypes.length === 0 || serviceReasonTypes.includes(reason.type)) return reason.type;
    const old = reason.type === `${OZ}reasonMisleadingSpam` ? `${OLD}reasonSpam` : category.legacy;
    return serviceReasonTypes.includes(old) ? old : serviceReasonTypes.includes(`${OLD}reasonOther`) ? `${OLD}reasonOther` : old;
};

/** Whether a moderation service takes this report (Bluesky's always does). */
export const serviceAccepts = (
    service: { subjectTypes?: string[]; subjectCollections?: string[]; reasonTypes?: string[] },
    kind: ReportSubjectKind,
    collection?: string,
) => {
    const type = labelerSubjectType(kind);
    if (service.subjectTypes && service.subjectTypes.length > 0 && !service.subjectTypes.includes(type)) return false;
    if (type === 'record' && collection && service.subjectCollections && service.subjectCollections.length > 0
        && !service.subjectCollections.includes(collection)) return false;
    return true;
};

/** Opens the Report drawer (`setReportTarget` in the store). */
export interface ReportTarget {
    kind: ReportSubjectKind;
    subject: import('../services/atp').ReportSubject;
    /** The record's collection (e.g. app.bsky.feed.post), for services that only take some. */
    collection?: string;
    /** The drawer's title, when it isn't "Report <kind>" (e.g. "Report conversation"). */
    title?: string;
    /** What is shown at the top of the drawer. */
    preview: { name: string; avatarUrl?: string; text?: string };
    /** Demo conversations (Settings → Advanced): nothing is sent. */
    demo?: boolean;
    /** After it was sent (e.g. hide the post). */
    onReported?: () => void;
}
