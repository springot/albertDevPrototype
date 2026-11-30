import { Login } from "@/api/interface/index";
import authMenuList from "@/assets/json/authMenuList.json";
import authButtonList from "@/assets/json/authButtonList.json";

const localLoginResponse = {
  code: 200,
  data: {
    access_token: "local-mock-token"
  },
  msg: "成功"
};

const uplotMenu: Menu.MenuOptions = {
  path: "/uplotChart",
  name: "uplotChart",
  component: "/uplotChart/index",
  meta: {
    icon: "TrendCharts",
    title: "uplot曲线图",
    isLink: "",
    isHide: false,
    isFull: false,
    isAffix: false,
    isKeepAlive: true
  }
};

const hasMenuName = (menuList: Menu.MenuOptions[], name: string): boolean => {
  return menuList.some(item => item.name === name || (item.children?.length ? hasMenuName(item.children, name) : false));
};

const mergeUplotMenu = (menuList: Menu.MenuOptions[]) => {
  return hasMenuName(menuList, uplotMenu.name) ? menuList : [...menuList, uplotMenu];
};

/**
 * @name 登录模块
 */
// 用户登录
export const loginApi = (_params: Login.ReqLoginForm) => {
  void _params;
  return Promise.resolve(localLoginResponse);
  // return http.post<Login.ResLogin>(PORT1 + `/login`, params, { loading: false }); // 控制当前请求不显示 loading
  // return http.post<Login.ResLogin>(PORT1 + `/login`, {}, { params }); // post 请求携带 query 参数  ==>  ?username=admin&password=123456
  // return http.post<Login.ResLogin>(PORT1 + `/login`, qs.stringify(params)); // post 请求携带表单参数  ==>  application/x-www-form-urlencoded
  // return http.get<Login.ResLogin>(PORT1 + `/login?${qs.stringify(params, { arrayFormat: "repeat" })}`); // get 请求可以携带数组等复杂参数
};

// 获取菜单列表
export const getAuthMenuListApi = () => {
  return Promise.resolve({ ...authMenuList, data: mergeUplotMenu(authMenuList.data) });
};

// 获取按钮权限
export const getAuthButtonListApi = () => {
  return Promise.resolve(authButtonList);
};

// 用户退出登录
export const logoutApi = () => {
  return Promise.resolve({ code: 200, data: null, msg: "成功" });
};
