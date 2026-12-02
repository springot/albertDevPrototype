import type { IncomingMessage, ServerResponse } from "node:http";

export class RequestError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export async function readJson(req: IncomingMessage, maxMegabytes = 2): Promise<unknown> {
  if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    throw new RequestError(415, "请提交 JSON 数据");
  }
  const origin = req.headers.origin;
  if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) {
    throw new RequestError(403, "请从项目页面提交请求");
  }

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > maxMegabytes * 1024 * 1024) {
      req.resume();
      throw new RequestError(413, `请求数据超过 ${maxMegabytes} MB`);
    }
    chunks.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError(400, "请求 JSON 格式不正确");
  }
}

export function sendJson(res: ServerResponse, body: unknown, status = 200) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json;charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}
