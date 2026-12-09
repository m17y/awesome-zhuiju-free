#!/usr/bin/env node
// 把仓库中的资源数据与可用性报告打包成静态站点可直接读取的 site/data.json。
// 用法: node scripts/build-site.mjs

import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = async (relativePath) =>
  JSON.parse(await readFile(path.join(root, relativePath), "utf8"));

const categoryNames = {
  online_video: "在线影视",
  video_app: "影视 APP",
  cloud_search: "网盘搜索",
  magnet_search: "磁力 BT",
  subtitles: "字幕资源",
  player: "播放器",
  subscription: "直播源",
  tvbox_config: "TVBox 接口",
  open_source: "开源项目",
};

const scoreKeys = ["more", "speed", "clean", "stable", "ease"];

const [resourcesFile, availabilityFile, verificationsFile] = await Promise.all([
  readJson("resources/resources.json"),
  readJson("reports/availability.json"),
  readJson("reports/verifications.json"),
]);

const availabilityById = new Map(
  (availabilityFile.results || []).map((item) => [item.resource_id, item]),
);

// 同一资源可能有多条人工验证记录，取日期最新的一条。
const verificationById = new Map();
for (const record of verificationsFile.records || []) {
  for (const id of record.resource_ids || []) {
    const previous = verificationById.get(id);
    if (!previous || String(record.checked_at || "") > String(previous.checked_at || "")) {
      verificationById.set(id, record);
    }
  }
}

const resources = resourcesFile.resources.map((resource) => {
  const scores = resource.scores || {};
  const values = scoreKeys.map((key) => Number(scores[key]) || 0);
  const overall = values.reduce((sum, value) => sum + value, 0) / scoreKeys.length;
  const availability = availabilityById.get(resource.id) || null;
  const manualVerification = verificationById.get(resource.id) || null;
  const verification = resource.verification || {};

  return {
    id: resource.id,
    name: resource.name,
    url: resource.url,
    link_url: resource.link_url || null,
    category: resource.category,
    category_name: categoryNames[resource.category] || resource.category,
    summary: resource.summary || resource.summary_short || "",
    tags: Array.isArray(resource.tags) ? resource.tags : [],
    access: resource.access || {},
    platforms: Array.isArray(resource.platforms) ? resource.platforms : [],
    scores,
    score: Math.round(overall * 10) / 10,
    risks: resource.risks || {},
    featured: Boolean(resource.featured),
    featured_order: resource.featured_order || 0,
    github: resource.github || null,
    added_at: resource.source?.added_at || null,
    verification: {
      status: verification.status || "unknown",
      last_checked: verification.last_checked || null,
      notes: verification.notes || null,
    },
    manual_verification: manualVerification
      ? {
          result: manualVerification.result || null,
          checked_at: manualVerification.checked_at || null,
          checked_by: manualVerification.checked_by || null,
          notes: manualVerification.notes || null,
        }
      : null,
    availability: availability
      ? {
          status: availability.status || "unknown",
          http_status: availability.http_status ?? null,
          response_ms: availability.response_ms ?? null,
          checked_at: availability.checked_at || null,
          final_url: availability.final_url || null,
          error: availability.error || null,
        }
      : null,
  };
});

const categories = Object.entries(categoryNames)
  .map(([id, name]) => ({
    id,
    name,
    count: resources.filter((resource) => resource.category === id).length,
  }))
  .filter((category) => category.count > 0)
  .sort((a, b) => b.count - a.count);

const payload = {
  version: 1,
  generated_at: new Date().toISOString(),
  data_updated_at: resourcesFile.updated_at || null,
  availability_generated_at: availabilityFile.generated_at || null,
  categories,
  resources,
};

const outDir = path.join(root, "site");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "data.json"), `${JSON.stringify(payload, null, 2)}\n`, "utf8");

console.log(
  `site/data.json 已生成: ${resources.length} 个资源, ${categories.length} 个分类, ${availabilityById.size} 条可用性记录`,
);
