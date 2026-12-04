const endpoint = `${import.meta.env.BASE_URL}mock/report`;

async function request(resource, body) {
  const response = await fetch(`${endpoint}/${resource}`, {
    method: body ? "POST" : "GET",
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message ?? "本地报告服务不可用，请通过 npm run serve 启动项目");
  }
  return response;
}

export async function loadReport() {
  const result = await (await request("draft")).json();
  return result.report;
}

// 后端返回 PDF 二进制数据，页面拿到 Blob 后可同时用于预览和下载。
export async function previewReport(report) {
  return (await request("preview", report)).blob();
}

export async function saveReport({ content, elements }) {
  console.log("saveReport", content, elements);
  await request("save", { content, elements });
}
