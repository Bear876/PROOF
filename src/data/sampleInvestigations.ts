import type { InvestigationReport } from '../types/proof';

export const SAMPLE_INVESTIGATIONS: InvestigationReport[] = [
  {
    id: 'demo-false-announcement',
    title: 'False University Closure Screenshot',
    categoryLabel: 'Demo 1: False Announcement',
    isDemo: true,
    demoNumber: 1,
    submissionMode: 'image',
    submittedSummary:
      'Circulated campus-alert style screenshot claiming University of Florida canceled all Spring 2026 in-person classes and exams.',
    fileName: 'uf-alert-screenshot-sample.png',
    extractedText:
      'UF ALERT NOTICE: Effective immediately, University of Florida is suspending all in-person classes and final examinations across Gainesville campuses until further notice. Do not report to lecture halls. Monitor this forwarded notice for updates.',
    overallStatus: 'contradicted',
    headlineSummary:
      'No official University of Florida channel corroborates this closure notice. Real campus-wide closures are always posted on ufalert.ufl.edu and ufl.edu.',
    whyThisMatters:
      'Screenshots of campus alerts are easy to fabricate with browser edits or template generators. Even if an image shows no obvious visual distortion, an uncorroborated screenshot cannot be treated as an official institutional notice.',
    mediaForensicsNote:
      'Visual layout mimics institutional alert typography, which does not establish authenticity. Absence of visible pixel tampering never proves a screenshot is genuine.',
    claims: [
      {
        id: 'd1-c1',
        claimText:
          'University of Florida suspended all in-person classes and final exams across Gainesville campuses.',
        kind: 'factual',
        verdict: 'missing_evidence',
        explanation:
          'No matching emergency advisory appears on UF official channels (ufalert.ufl.edu or ufl.edu). Absence of an official record on primary campus portals indicates the screenshot lacks institutional corroboration.',
        sourceIds: ['d1-s1', 'd1-s2'],
      },
      {
        id: 'd1-c2',
        claimText:
          'Students should rely on forwarded screenshots instead of official university portals for updates.',
        kind: 'opinion',
        verdict: 'contradicted',
        explanation:
          'Official campus safety guidance instructs students and staff to verify closures exclusively through official .edu emergency alert portals and campus-wide email gateways, not forwarded social screenshots.',
        sourceIds: ['d1-s1', 'd1-s3'],
      },
    ],
    evidenceMap: [
      {
        id: 'd1-m1',
        submittedPoint: 'Claims immediate campus-wide cancellation of classes and finals at UF.',
        primarySourceFinding:
          'Official emergency notices for UF are published directly on ufalert.ufl.edu and ufl.edu, with no corroborating notice for this screenshot.',
        relationship: 'conflicts',
        sourceTitle: 'UF Alert System (ufalert.ufl.edu)',
      },
      {
        id: 'd1-m2',
        submittedPoint: 'Uses official-looking alert header to imply institutional authority.',
        primarySourceFinding:
          'Higher-education reporting documents recurring campus hoax alerts that mimic official emergency communications.',
        relationship: 'missing_context',
        sourceTitle: 'Inside Higher Ed: Campus Hoax Coverage',
      },
    ],
    sourceTrace: [
      {
        id: 'd1-t1',
        stageLabel: 'Official Institutional Channel',
        dateOrTimeframe: 'Primary Baseline',
        description:
          'University of Florida posts verified operational changes and weather closures exclusively on ufl.edu and ufalert.ufl.edu.',
        sourceUrl: 'https://ufalert.ufl.edu/',
      },
      {
        id: 'd1-t2',
        stageLabel: 'Uncorroborated Screenshot',
        dateOrTimeframe: 'Submitted Item',
        description:
          'Forwarded graphic instructs recipients not to report to class while citing no verifiable ufl.edu URL, timestamped alert ID, or official bulletin.',
      },
    ],
    sources: [
      {
        id: 'd1-s1',
        title: 'UF Alert: Official University of Florida Emergency Notifications',
        url: 'https://ufalert.ufl.edu/',
        domain: 'ufalert.ufl.edu',
        sourceType: 'official',
        snippet:
          'Official University of Florida portal for verified campus safety advisories, weather closures, and operational updates.',
      },
      {
        id: 'd1-s2',
        title: 'University of Florida Official Homepage',
        url: 'https://www.ufl.edu/',
        domain: 'ufl.edu',
        sourceType: 'official',
        snippet:
          'Primary institutional domain where university-wide academic calendar changes and emergency banners are published.',
      },
      {
        id: 'd1-s3',
        title: 'Inside Higher Ed: Colleges Face Hoaxes as Fall Classes Start',
        url: 'https://www.insidehighered.com/news/students/safety/2025/08/26/colleges-face-shooting-hoaxes-fall-classes-start',
        domain: 'insidehighered.com',
        sourceType: 'news',
        snippet:
          'Documents campus hoax waves and advises students and staff to rely on verified institutional alert channels.',
      },
    ],
    uncertainties: [
      'A static sample screenshot is evaluated against UF primary portal standards; run Live Web Verification below to check today’s real-time web state.',
      'Even clean image metadata cannot prove authenticity on its own without matching an official institutional record.',
    ],
    createdAt: '2026-12-14T12:00:00.000Z',
  },
  {
    id: 'demo-misleading-statistic',
    title: 'Misrepresented 818,000 Jobs Revision Claim',
    categoryLabel: 'Demo 2: Misleading Statistic',
    isDemo: true,
    demoNumber: 2,
    submissionMode: 'text',
    submittedSummary:
      'Viral social post claiming the U.S. Bureau of Labor Statistics "erased 818,000 jobs overnight" and proved earlier monthly reports were fabricated.',
    extractedText:
      'BREAKING: The Bureau of Labor Statistics just silently deleted 818,000 jobs overnight! That proves every monthly jobs number this past year was fake and cooked for headlines.',
    overallStatus: 'misleading_context',
    headlineSummary:
      'The 818,000 figure comes from a real BLS benchmark update, but the post misrepresents a routine annual survey revision as deliberate data fabrication.',
    whyThisMatters:
      'Real numbers stripped of their methodology often mislead people more effectively than outright fake numbers. Checking the original BLS release shows what changed and why.',
    claims: [
      {
        id: 'd2-c1',
        claimText:
          'The Bureau of Labor Statistics reported an 818,000 downward revision to U.S. nonfarm payrolls for the 12 months ending March 2024.',
        kind: 'factual',
        verdict: 'corroborated',
        explanation:
          'Confirmed by the BLS preliminary benchmark announcement on August 21, 2024, which revised total nonfarm employment down by 818,000 jobs (roughly 0.5% of total nonfarm payrolls).',
        sourceIds: ['d2-s1', 'd2-s2'],
      },
      {
        id: 'd2-c2',
        claimText:
          'The revision occurred "silently overnight" and proves monthly reports were fabricated.',
        kind: 'opinion',
        verdict: 'contradicted',
        explanation:
          'Annual preliminary benchmark revisions are scheduled, publicly announced every August to reconcile monthly establishment survey estimates against state unemployment insurance tax records (QCEW covering ~97% of jobs). FactCheck.org and former BLS commissioners from both parties note career statisticians do not alter underlying data.',
        sourceIds: ['d2-s1', 'd2-s2'],
      },
    ],
    evidenceMap: [
      {
        id: 'd2-m1',
        submittedPoint: 'Cites 818,000 jobs revision.',
        primarySourceFinding:
          'BLS August 21, 2024 preliminary benchmark reported -818,000 (-0.5%) over 12 months through March 2024.',
        relationship: 'matches',
        sourceTitle: 'U.S. Bureau of Labor Statistics (bls.gov)',
      },
      {
        id: 'd2-m2',
        submittedPoint: 'Frames the number as sudden deletion proving deliberate fraud.',
        primarySourceFinding:
          'Benchmarking is a decades-old annual reconciliation replacing sample estimates with near-universal unemployment tax records.',
        relationship: 'conflicts',
        sourceTitle: 'FactCheck.org: BLS Jobs Revision Analysis',
      },
    ],
    sourceTrace: [
      {
        id: 'd2-t1',
        stageLabel: 'Original Primary Data',
        dateOrTimeframe: 'August 21, 2024',
        description:
          'BLS publishes its scheduled Current Employment Statistics (CES) Preliminary Benchmark Announcement showing a -818,000 (-0.5%) adjustment for March 2024.',
        sourceUrl: 'https://www.bls.gov/ces/notices/2024/2024-preliminary-benchmark-revision.htm',
      },
      {
        id: 'd2-t2',
        stageLabel: 'Independent Context Check',
        dateOrTimeframe: 'August 2024',
        description:
          'FactCheck.org documents how the revision reflects survey-to-tax-record reconciliation rather than job losses happening overnight or political manipulation.',
        sourceUrl:
          'https://www.factcheck.org/2024/08/trump-calls-a-routine-revision-of-job-numbers-a-lie/',
      },
      {
        id: 'd2-t3',
        stageLabel: 'Viral Social Framing',
        dateOrTimeframe: 'Submitted Post',
        description:
          'Post lifts the real 818,000 number while omitting the 0.5% denominator, 12-month window, and annual benchmark methodology.',
      },
    ],
    sources: [
      {
        id: 'd2-s1',
        title: 'BLS Preliminary Benchmark Revision Announcement (2024)',
        url: 'https://www.bls.gov/ces/notices/2024/2024-preliminary-benchmark-revision.htm',
        domain: 'bls.gov',
        sourceType: 'primary_data',
        snippet:
          'Official Bureau of Labor Statistics release detailing the annual preliminary benchmark revision to Current Employment Statistics payroll estimates.',
      },
      {
        id: 'd2-s2',
        title: 'FactCheck.org: Routine Revision of Job Numbers Explained',
        url: 'https://www.factcheck.org/2024/08/trump-calls-a-routine-revision-of-job-numbers-a-lie/',
        domain: 'factcheck.org',
        sourceType: 'fact_check',
        snippet:
          'Explains how monthly employer surveys are routinely benchmarked against QCEW unemployment insurance records and refutes fabrication claims.',
      },
      {
        id: 'd2-s3',
        title: 'CBS News: U.S. Jobs Revision of 818,000 Explained',
        url: 'https://www.cbsnews.com/news/jobs-report-revision-bls-818000-fewer-jobs-what-it-means/',
        domain: 'cbsnews.com',
        sourceType: 'news',
        snippet:
          'Breaks down why the annual QCEW benchmark updated payroll estimates by 0.5% and what the adjustment means for monthly reports.',
      },
    ],
    uncertainties: [
      'Preliminary benchmark revisions announced in August are themselves subject to final benchmark updates the following February.',
      'Economists can legitimately debate whether initial survey response rates need improvement, which is distinct from claiming fabrication.',
    ],
    createdAt: '2026-12-14T12:05:00.000Z',
  },
  {
    id: 'demo-misattributed-image',
    title: 'Viral "Shark on Flooded Highway" Photo',
    categoryLabel: 'Demo 3: Misattributed Image',
    isDemo: true,
    demoNumber: 3,
    submissionMode: 'image',
    submittedSummary:
      'Viral photograph shared with the claim that a great white shark was photographed swimming down a flooded Houston highway during Hurricane Harvey.',
    fileName: 'flooded-highway-shark-claim.jpg',
    extractedText:
      'Caption attached to image: "Unreal scene in Houston right now during Hurricane Harvey: a great white shark spotted swimming down the flooded freeway next to traffic."',
    overallStatus: 'contradicted',
    headlineSummary:
      'This widely circulated photograph is a documented composite hoax first traced to 2011, combining a 2005 ocean kayak photo with an unrelated flooded street.',
    whyThisMatters:
      'Old or edited photos reliably resurface during major storms and emergencies. Tracing when and where an image first appeared prevents false panic and misattribution.',
    mediaForensicsNote:
      'Image provenance contradicts the caption. Even if a compressed social repost hides editing seams, image matching and publication history disprove the claim.',
    claims: [
      {
        id: 'd3-c1',
        claimText:
          'The photograph was taken on a flooded Houston highway during Hurricane Harvey.',
        kind: 'factual',
        verdict: 'contradicted',
        explanation:
          'Snopes traced this exact image back to 2011 during Hurricane Irene in Puerto Rico, years before Hurricane Harvey (2017), and confirmed it has been repeatedly misattributed during Sandy, Matthew, Harvey, and later storms.',
        sourceIds: ['d3-s1', 'd3-s2'],
      },
      {
        id: 'd3-c2',
        claimText: 'The photo captures an authentic unedited shark swimming down a city highway.',
        kind: 'factual',
        verdict: 'contradicted',
        explanation:
          'The shark was lifted from a legitimate 2005 wildlife photograph (published in Africa Geographic) showing a great white shark trailing a kayaker, then pasted onto a flooded street scene.',
        sourceIds: ['d3-s1', 'd3-s3'],
      },
    ],
    evidenceMap: [
      {
        id: 'd3-m1',
        submittedPoint: 'Claims photo shows a shark on a Houston highway during Hurricane Harvey (2017).',
        primarySourceFinding:
          'Documented circulating online as early as August 2011 during Hurricane Irene, six years before Hurricane Harvey.',
        relationship: 'conflicts',
        sourceTitle: 'Snopes: Fake Hurricane Photographs',
      },
      {
        id: 'd3-m2',
        submittedPoint: 'Presents image as a single real-world flood photograph.',
        primarySourceFinding:
          'Composite combines a 2005 Africa Geographic kayak-and-shark photo with a flooded roadway background.',
        relationship: 'conflicts',
        sourceTitle: 'Hurricane Shark Provenance Record',
      },
    ],
    sourceTrace: [
      {
        id: 'd3-t1',
        stageLabel: 'Original Shark Photograph',
        dateOrTimeframe: '2005',
        description:
          'Original wildlife photograph published in Africa Geographic showing a great white shark swimming behind a sea kayaker.',
        sourceUrl: 'https://en.wikipedia.org/wiki/Hurricane_Shark',
      },
      {
        id: 'd3-t2',
        stageLabel: 'First Composite Appearance',
        dateOrTimeframe: 'August 2011',
        description:
          'Composite street-and-shark image circulates on social media falsely labeled as Puerto Rico during Hurricane Irene.',
        sourceUrl: 'https://www.snopes.com/collections/fake-hurricane-photographs/',
      },
      {
        id: 'd3-t3',
        stageLabel: 'Repeated Storm Recycling',
        dateOrTimeframe: '2012 to Present',
        description:
          'Re-shared with updated captions claiming Hurricane Sandy, Matthew, Harvey (Houston), and subsequent floods.',
        sourceUrl: 'https://www.snopes.com/fact-check/hurricane-sandy-photographs/',
      },
    ],
    sources: [
      {
        id: 'd3-s1',
        title: 'Snopes: Fake Hurricane Photographs Collection',
        url: 'https://www.snopes.com/collections/fake-hurricane-photographs/',
        domain: 'snopes.com',
        sourceType: 'fact_check',
        snippet:
          'Documents the recurring highway shark composite hoax and other edited storm photos recycled across hurricanes.',
      },
      {
        id: 'd3-s2',
        title: 'Snopes: Hurricane Sandy Photographs Fact Check',
        url: 'https://www.snopes.com/fact-check/hurricane-sandy-photographs/',
        domain: 'snopes.com',
        sourceType: 'fact_check',
        snippet:
          'Examines viral shark-in-flooded-street images recycled during major U.S. hurricanes.',
      },
      {
        id: 'd3-s3',
        title: 'Hurricane Shark Composite History (Reference)',
        url: 'https://en.wikipedia.org/wiki/Hurricane_Shark',
        domain: 'en.wikipedia.org',
        sourceType: 'web',
        snippet:
          'Traces the 2005 Africa Geographic kayaker photograph used to assemble the viral 2011 street-shark hoax.',
      },
    ],
    uncertainties: [
      'Floodwaters near coastal areas have occasionally produced separate verified videos of marine animals washed inland, which should be evaluated case by case rather than assumed fake.',
    ],
    createdAt: '2026-12-14T12:10:00.000Z',
  },
];
