import type { IncomingMessage, ServerResponse } from "http";
import type { PluginOption } from "vite";

interface MockUser {
  id: string;
  username: string;
  gender: number;
  user: {
    detail: {
      age: number;
    };
  };
  idCard: string;
  email: string;
  address: string;
  createTime: string;
  status: number;
  sourceType: number;
  autoParseStatus: number;
  avatar: string;
  photo: string[];
  departmentId: string;
  children?: MockUser[];
}

interface UserListParams {
  pageNum?: number;
  pageSize?: number;
  username?: string;
  gender?: number;
  idCard?: string;
  email?: string;
  address?: string;
  status?: number;
  departmentId?: string;
}

const users: MockUser[] = Array.from({ length: 36 }, (_, index) => {
  const id = String(index + 1);
  const sourceType = index % 5 === 0 ? 2 : 1;

  return {
    id,
    username: ["张三", "李四", "王五", "赵六", "钱七", "孙八"][index % 6] + id,
    gender: index % 2 === 0 ? 1 : 2,
    user: {
      detail: {
        age: 20 + (index % 18)
      }
    },
    idCard: `1101011990${String(index + 1).padStart(2, "0")}01001X`,
    email: `user${id}@geeker.local`,
    address: ["北京市朝阳区", "上海市浦东新区", "杭州市西湖区", "深圳市南山区"][index % 4],
    createTime: `2026-08-${String((index % 28) + 1).padStart(2, "0")} 09:${String(index % 60).padStart(2, "0")}:00`,
    status: index % 4 === 0 ? 0 : 1,
    sourceType,
    autoParseStatus: sourceType === 2 ? index % 3 : 1,
    avatar: "https://i.gtimg.cn/club/item/face/img/2/15922_100.gif",
    photo: [],
    departmentId: String((index % 4) + 1)
  };
});

const departmentList = [
  {
    id: "1",
    name: "研发部",
    children: [
      { id: "11", name: "前端组" },
      { id: "12", name: "后端组" }
    ]
  },
  {
    id: "2",
    name: "产品部",
    children: [
      { id: "21", name: "产品设计组" },
      { id: "22", name: "数据分析组" }
    ]
  },
  { id: "3", name: "运营部" },
  { id: "4", name: "测试部" }
];

const roleList = [
  { id: "1", name: "超级管理员" },
  { id: "2", name: "普通管理员" },
  { id: "3", name: "访客" }
];

const ok = <T>(data: T, msg = "请求成功") => ({
  code: 200,
  msg,
  data
});

const readBody = (req: IncomingMessage) => {
  return new Promise<UserListParams>(resolve => {
    const chunks: Buffer[] = [];

    req.on("data", chunk => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      const text = Buffer.concat(chunks).toString("utf-8");
      if (!text) return resolve({});

      try {
        resolve(JSON.parse(text));
      } catch {
        resolve({});
      }
    });
  });
};

const sendJson = (res: ServerResponse, data: unknown) => {
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json;charset=utf-8");
  res.end(JSON.stringify(data));
};

const filterUsers = (params: UserListParams) => {
  return users.filter(user => {
    if (params.username && !user.username.includes(params.username)) return false;
    if (params.gender !== undefined && Number(params.gender) !== user.gender) return false;
    if (params.status !== undefined && Number(params.status) !== user.status) return false;
    if (params.idCard && !user.idCard.includes(params.idCard)) return false;
    if (params.email && !user.email.includes(params.email)) return false;
    if (params.address && !user.address.includes(params.address)) return false;
    if (params.departmentId && user.departmentId !== String(params.departmentId)) return false;
    return true;
  });
};

const getUserPage = (params: UserListParams) => {
  const pageNum = Number(params.pageNum) || 1;
  const pageSize = Number(params.pageSize) || 10;
  const filteredUsers = filterUsers(params);
  const start = (pageNum - 1) * pageSize;

  return {
    list: filteredUsers.slice(start, start + pageSize),
    pageNum,
    pageSize,
    total: filteredUsers.length
  };
};

const getUserTree = (params: UserListParams) => {
  const page = getUserPage(params);

  return {
    ...page,
    list: page.list.map((user, index) => ({
      ...user,
      children:
        index % 3 === 0
          ? [
              {
                ...user,
                id: `${user.id}-child`,
                username: `${user.username}-子级`
              }
            ]
          : undefined
    }))
  };
};

export const geekerMockPlugin = (): PluginOption => ({
  name: "vite-plugin-geeker-local-mock",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const pathname = new URL(req.url || "", "http://localhost").pathname;

      if (!pathname.startsWith("/api/geeker/user/")) {
        next();
        return;
      }

      const body = await readBody(req);

      if (pathname === "/api/geeker/user/list") {
        sendJson(res, ok(getUserPage(body)));
        return;
      }

      if (pathname === "/api/geeker/user/tree/list") {
        sendJson(res, ok(getUserTree(body)));
        return;
      }

      if (pathname === "/api/geeker/user/status") {
        sendJson(
          res,
          ok([
            { userLabel: "启用", userValue: 1, userStatus: 1 },
            { userLabel: "禁用", userValue: 0, userStatus: 0 }
          ])
        );
        return;
      }

      if (pathname === "/api/geeker/user/gender") {
        sendJson(
          res,
          ok([
            { genderLabel: "男", genderValue: 1 },
            { genderLabel: "女", genderValue: 2 }
          ])
        );
        return;
      }

      if (pathname === "/api/geeker/user/department") {
        sendJson(res, ok(departmentList));
        return;
      }

      if (pathname === "/api/geeker/user/role") {
        sendJson(res, ok(roleList));
        return;
      }

      sendJson(res, ok(null));
    });
  }
});
