import type { ExperimentReportDataSource, ExperimentReportDraft } from "./experimentReportApi.js";
import type { FormConfiguration, SavedFormRecord } from "./form/experimentFormModel.js";

const settings = "settings";
const records = "records";
const formKey = "form";
const reportKey = "report";

function readResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 表单规则和编辑器节点与 HTTP 适配器使用同一种 JSON 格式，去掉 Vue 的代理对象。
const cloneJson = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const createId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
const summarize = ({ id, name, code, savedAt }: SavedFormRecord) => ({ id, name, code, savedAt });

export function createBrowserExperimentReportDataSource(databaseName = "formcreate-wangeditor-pdf"): ExperimentReportDataSource {
  let connection: Promise<IDBDatabase> | undefined;

  function openDatabase() {
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(settings);
        request.result.createObjectStore(records, { keyPath: "id" });
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => {
          database.close();
          connection = undefined;
        };
        resolve(database);
      };
    }).catch(error => {
      connection = undefined;
      throw error;
    });
    return connection;
  }

  async function run<T>(stores: string | string[], mode: IDBTransactionMode, work: (transaction: IDBTransaction) => Promise<T>) {
    const database = await openDatabase();
    const transaction = database.transaction(stores, mode);
    const committed = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error("实验报告存储操作已取消"));
    });
    const [result] = await Promise.all([work(transaction), committed]);
    return result;
  }

  return {
    async loadForm() {
      const saved = await run(settings, "readonly", transaction =>
        readResult<FormConfiguration | undefined>(transaction.objectStore(settings).get(formKey))
      );
      return saved ?? null;
    },
    async saveForm(definition) {
      const snapshot = cloneJson(definition);
      await run(settings, "readwrite", async transaction => {
        const store = transaction.objectStore(settings);
        const current: FormConfiguration | undefined = await readResult(store.get(formKey));
        if (current && JSON.stringify(current.definition) === JSON.stringify(snapshot)) return;
        await readResult(store.put({ definition: snapshot, revision: createId() }, formKey));
      });
    },
    async listRecords() {
      const saved: SavedFormRecord[] = await run(records, "readonly", transaction =>
        readResult(transaction.objectStore(records).getAll())
      );
      return saved.map(summarize).sort((left, right) => right.savedAt.localeCompare(left.savedAt));
    },
    async getRecord(id) {
      const record: SavedFormRecord | undefined = await run(records, "readonly", transaction =>
        readResult(transaction.objectStore(records).get(id))
      );
      if (!record) throw new Error("实验表单记录不存在");
      return record;
    },
    async createRecord(entry) {
      const values = cloneJson(entry.values);
      const name = entry.name.trim();
      const code = entry.code.trim();
      if (!name || !code) throw new Error("请填写表单名称和表单编码");
      return run([settings, records], "readwrite", async transaction => {
        const current: FormConfiguration | undefined = await readResult(transaction.objectStore(settings).get(formKey));
        if (!current?.definition.rules.length || current.revision !== entry.revision) {
          throw new Error("实验表单配置已变更，请重新打开新增表单记录");
        }
        const record = {
          id: createId(),
          name,
          code,
          values,
          revision: entry.revision,
          savedAt: new Date().toISOString(),
          definition: current.definition
        };
        await readResult(transaction.objectStore(records).add(record));
        return summarize(record);
      });
    },
    async loadReport() {
      const saved = await run(settings, "readonly", transaction =>
        readResult<ExperimentReportDraft | undefined>(transaction.objectStore(settings).get(reportKey))
      );
      return saved ?? null;
    },
    async saveReport(report) {
      const snapshot = cloneJson(report);
      await run(settings, "readwrite", transaction => readResult(transaction.objectStore(settings).put(snapshot, reportKey)));
    },
    async getRecordApproval() {
      return {
        approvalNodes: [
          {
            label: "编写",
            entries: [
              { name: "王肖", date: "2026-11-12 12:00:02" },
              { name: "赵六", date: "2026-11-12 14:15:30" }
            ]
          },
          { label: "校核", entries: [{ name: "张三", date: "2026-11-12 12:00:02" }] },
          { label: "审定", entries: [{ name: "李四", date: "2026-11-12 12:00:02" }] },
          { label: "会签", entries: [] },
          { label: "复核", entries: [{ name: "周七", date: "2026-11-13 09:30:00" }] },
          { label: "批准", entries: [{ name: "王五", date: "2026-12-01 13:42:56" }] }
        ],
        approvals: [
          { approver: "李四", date: "2026-12-01 12:22:01" },
          { approver: "王五", date: "2026-12-01 13:42:56" }
        ]
      };
    }
  };
}
