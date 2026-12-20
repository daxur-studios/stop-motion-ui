// Optional adapter. No provider dependency in the recorder or credentials here.
import { checkFlicker } from '@daxur-studios/stop-motion-ui';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [video, root, cli, preset, mode, ...extra] = process.argv.slice(2);
if (
  !video ||
  !root ||
  extra.length ||
  (cli && (!['ui-demo', 'game-3d'].includes(preset) || !['estimate', 'send'].includes(mode)))
) {
  throw Error(
    'Usage: node review-regions.mjs video.mp4 output-directory [decision-cli.mjs ui-demo|game-3d estimate|send]',
  );
}
await mkdir(root, { recursive: true });
const dir = await mkdtemp(path.resolve(root, 'review-'));
const file = path.join(dir, 'report.json');
const scan = await checkFlicker(video, {
  regions: true,
  evidenceDir: dir,
  heatmapPath: path.join(dir, 'peak.png'),
  onlyWriteHeatmapOnFlicker: true,
});
const review = { ...scan, provider: cli ? 'pending' : 'off', costUsd: 0, estimatedCostUsd: 0, calls: [] };
const save = () => writeFile(file, JSON.stringify(review, null, 2));
console.error(file);
await save();

if (cli) {
  const ranked = scan.local.regions;
  const ordered = ranked.toSorted((a, b) => a.index - b.index);
  const sample = new Set([ranked[0], ordered[0], ordered.at(-1)].filter(Boolean));
  const jobs = [
    [
      scan.video,
      [
        '--preset',
        preset,
        '--ask',
        'instability:Does a surface detail flicker or vanish and return unexpectedly, excluding cuts and ordinary motion?',
      ],
    ],
  ];
  for (const hit of sample)
    jobs.push([
      hit.evidence,
      [
        '--resolution',
        'high',
        '--context',
        'Three consecutive aligned crops, top to bottom. Ignore the magenta outline and frame labels.',
        '--ask',
        'dropout:Inside the box, is a distinct surface detail visible in both outer rows but missing in the middle row? Exclude a passing pointer or ordinary motion.',
      ],
    ]);
  try {
    for (const [media, args] of jobs) {
      const dry = mode === 'estimate';
      const result = JSON.parse(
        execFileSync(
          process.execPath,
          [path.resolve(cli), 'decide', media, ...args, '--json', ...(dry ? ['--dry-run'] : [])],
          { encoding: 'utf8', windowsHide: true },
        ),
      );
      if (
        !result.ok ||
        result.dryRun !== dry ||
        !Number.isFinite(result.costUsd) ||
        !Number.isFinite(result.estimatedCostUsd)
      )
        throw Error('Invalid decision response');
      const { answers, costUsd, estimatedCostUsd, model, proxied, fingerprint } = result;
      review.calls.push({ media, answers, costUsd, estimatedCostUsd, model, proxied, fingerprint });
      review.costUsd += costUsd;
      review.estimatedCostUsd += estimatedCostUsd;
      if (!dry) {
        const full = media === scan.video;
        if (
          typeof answers[full ? 'instability' : 'dropout']?.yes !== 'boolean' ||
          (full && !answers.verdict?.topChoice)
        )
          throw Error('Incomplete decision');
        if (
          (full && answers.verdict.topChoice !== 'ship') ||
          Object.entries(answers).some(([key, a]) => key !== 'verdict' && a.yes !== false)
        )
          review.verdict = 'review';
      }
      await save();
    }
    review.provider = mode === 'estimate' ? 'estimate' : 'complete';
  } catch (error) {
    review.provider = 'incomplete';
    review.verdict = 'review';
    throw error;
  } finally {
    await save();
  }
}
console.log(
  JSON.stringify({
    file,
    verdict: review.verdict,
    provider: review.provider,
    costUsd: review.costUsd,
    estimatedCostUsd: review.estimatedCostUsd,
    regions: scan.local.regions.length,
  }),
);
if (review.verdict !== 'no-alerts') process.exitCode = 1;
