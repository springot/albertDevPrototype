import { ReqPage, ResPage } from "@/api/interface";

export interface AntDesignPaginationRow {
  id: number;
  name: string;
  department: string;
  owner: string;
  status: "启用" | "停用";
  amount: number;
  createdAt: string;
}

export interface AntDesignPaginationParams extends ReqPage {
  name?: string;
  department?: string;
  status?: AntDesignPaginationRow["status"];
}

const departments = ["研发部", "产品部", "市场部", "运营部", "财务部", "客服部"];
const owners = ["张三", "李四", "王五", "赵六", "钱七", "孙八"];

const mockTableList: AntDesignPaginationRow[] = Array.from({ length: 126 }, (_, index) => {
  const id = index + 1;
  return {
    id,
    name: `项目数据 ${String(id).padStart(3, "0")}`,
    department: departments[index % departments.length],
    owner: owners[index % owners.length],
    status: index % 4 === 0 ? "停用" : "启用",
    amount: 1800 + id * 137,
    createdAt: `2026-05-${String((index % 28) + 1).padStart(2, "0")}`
  };
});

export const getAntDesignPaginationList = (params: AntDesignPaginationParams): Promise<ResPage<AntDesignPaginationRow>> => {
  const { pageNum, pageSize, name = "", department, status } = params;
  const keyword = name.trim();
  const filteredList = mockTableList.filter(item => {
    const matchName = keyword ? item.name.includes(keyword) : true;
    const matchDepartment = department ? item.department === department : true;
    const matchStatus = status ? item.status === status : true;
    return matchName && matchDepartment && matchStatus;
  });
  const start = (pageNum - 1) * pageSize;
  const list = filteredList.slice(start, start + pageSize);

  return new Promise(resolve => {
    setTimeout(() => {
      resolve({
        list,
        pageNum,
        pageSize,
        total: filteredList.length
      });
    }, 300);
  });
};

export const getAntDesignPaginationDepartments = () => departments;
