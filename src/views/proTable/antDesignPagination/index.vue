<template>
  <div class="ant-design-pagination table-box">
    <div class="card table-main">
      <div class="table-header">
        <div class="header-button-lf">
          <span class="title">ant-design-vue 分页表格</span>
          <span class="summary">共 {{ total }} 条 mock 数据，当前第 {{ currentPage }} / {{ pageCount }} 页</span>
        </div>
      </div>

      <div class="query-form">
        <a-space wrap>
          <a-input v-model:value="queryForm.name" allow-clear placeholder="请输入项目名称" />
          <a-select
            v-model:value="queryForm.department"
            allow-clear
            placeholder="请选择部门"
            :options="departmentOptions"
            class="query-select"
          />
          <a-select
            v-model:value="queryForm.status"
            allow-clear
            placeholder="请选择状态"
            :options="statusOptions"
            class="query-select"
          />
          <a-button type="primary" @click="handleSearch">查询</a-button>
          <a-button @click="handleReset">重置</a-button>
        </a-space>
      </div>

      <a-table
        row-key="id"
        :columns="columns"
        :data-source="tableData"
        :loading="loading"
        :pagination="pagination"
        :scroll="tableScroll"
        bordered
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'status'">
            <a-tag :color="record.status === '启用' ? 'success' : 'default'">{{ record.status }}</a-tag>
          </template>
          <template v-if="column.key === 'amount'">￥{{ record.amount.toLocaleString() }}</template>
        </template>
      </a-table>
    </div>
  </div>
</template>

<script setup lang="ts" name="antDesignPaginationTable">
import { computed, onMounted, reactive, ref } from "vue";
import {
  Button as AButton,
  Input as AInput,
  Select as ASelect,
  Space as ASpace,
  Table as ATable,
  Tag as ATag
} from "ant-design-vue";
import type { TableColumnsType, TablePaginationConfig } from "ant-design-vue";
import { useOffsetPagination, useWindowSize } from "@vueuse/core";
import {
  AntDesignPaginationRow,
  getAntDesignPaginationDepartments,
  getAntDesignPaginationList
} from "@/api/modules/antDesignPagination";

const departments = getAntDesignPaginationDepartments();
const defaultPage = 1;
const defaultPageSize = 10;
const emptyQuery = {
  name: "",
  department: undefined as string | undefined,
  status: undefined as AntDesignPaginationRow["status"] | undefined
};

const queryForm = reactive({ ...emptyQuery });
const searchParam = reactive({ ...emptyQuery });
const departmentOptions = departments.map(item => ({ label: item, value: item }));
const statusOptions = ["启用", "停用"].map(item => ({ label: item, value: item }));
const tableData = ref<AntDesignPaginationRow[]>([]);
const total = ref(0);
const loading = ref(false);

const { currentPage, currentPageSize, pageCount } = useOffsetPagination({
  total,
  page: ref(defaultPage),
  pageSize: ref(defaultPageSize)
});
const { height } = useWindowSize();

const columns = computed<TableColumnsType<AntDesignPaginationRow>>(() => [
  { title: "ID", dataIndex: "id", key: "id", width: 80, align: "center" },
  { title: "项目名称", dataIndex: "name", key: "name", width: 180 },
  { title: "部门", dataIndex: "department", key: "department", width: 120 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 120 },
  { title: "状态", dataIndex: "status", key: "status", width: 100, align: "center" },
  { title: "合同金额", dataIndex: "amount", key: "amount", width: 140, align: "right" },
  { title: "创建日期", dataIndex: "createdAt", key: "createdAt", width: 140, align: "center" }
]);

const tableScroll = computed(() => ({
  x: 920,
  y: Math.max(height.value - 390, 260)
}));

const pagination = computed<TablePaginationConfig>(() => ({
  current: currentPage.value,
  pageSize: currentPageSize.value,
  total: total.value,
  showSizeChanger: true,
  showQuickJumper: true,
  pageSizeOptions: ["10", "20", "50"],
  showTotal: count => `共 ${count} 条`,
  onChange: (page, pageSize) => {
    getTableList(page, pageSize);
  }
}));

const getTableList = async (pageNum = currentPage.value, pageSize = currentPageSize.value) => {
  loading.value = true;
  try {
    const data = await getAntDesignPaginationList({
      pageNum,
      pageSize,
      ...searchParam
    });
    tableData.value = data.list;
    total.value = data.total;
    currentPage.value = data.pageNum;
    currentPageSize.value = data.pageSize;
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  Object.assign(searchParam, queryForm);
  getTableList(defaultPage, defaultPageSize);
};

const handleReset = () => {
  Object.assign(queryForm, emptyQuery);
  Object.assign(searchParam, emptyQuery);
  getTableList(defaultPage, defaultPageSize);
};

onMounted(() => {
  getTableList(defaultPage, defaultPageSize);
});
</script>

<style scoped lang="scss">
.ant-design-pagination {
  .table-main {
    overflow: hidden;
  }

  .table-header {
    margin-bottom: 15px;
  }

  .query-form {
    margin-bottom: 15px;
  }

  .query-select {
    width: 180px;
  }

  .title {
    font-size: 18px;
    font-weight: 600;
    color: var(--el-text-color-primary);
  }

  .summary {
    font-size: 14px;
    color: var(--el-text-color-secondary);
  }
}
</style>
