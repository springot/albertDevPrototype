import http from "@/api";

export interface Category {
  id: string;
  name: string;
  parentId?: string | null;
  sort?: number;
  children?: Category[];
}

export interface AddCategoryParams {
  name: string;
  parentId: string | null;
}

export interface UpdateCategoryParams extends AddCategoryParams {
  id: string;
  sort: number;
}

type ApiCategory = Omit<Category, "children"> & {
  child?: ApiCategory[] | null;
  children?: ApiCategory[];
};

// 接口路径和字段按约定定义，实际后端不同时只需在此处调整。
export const queryCategories = async () => {
  const result = await http.get<ApiCategory[]>("/category/tree", {}, { loading: false });
  // 统一在接口边界兼容 child，页面和表格继续使用 children。
  const normalize = (list: ApiCategory[]): Category[] =>
    list.map(({ child, children, ...item }) => {
      const nodes = child ?? children;
      return { ...item, ...(nodes?.length ? { children: normalize(nodes) } : {}) };
    });
  return { ...result, data: normalize(result.data) };
};

// sort 按目标父分类下从 1 开始的位置传入，后端负责移动并调整其他同级分类的顺序。
export const sortCategory = (params: UpdateCategoryParams) => http.post("/category/sort", params, { loading: false });

export const addCategory = (params: AddCategoryParams) => http.post("/category/add", params, { loading: false });

export const editCategory = (params: UpdateCategoryParams) => http.post("/category/edit", params, { loading: false });

export const removeCategory = (id: string) => http.post("/category/delete", { id }, { loading: false });
