import type {
  ExperimentCurveQuery,
  ExperimentCurveValue,
  ExperimentParameterValue,
  ExperimentUnitQuery
} from "./experimentFormModel";

const plants = [
  {
    label: "北区电厂",
    value: "north",
    units: [
      { label: "1 号机组", value: "N1", output: 320 },
      { label: "2 号机组", value: "N2", output: 300 }
    ]
  },
  {
    label: "南区电厂",
    value: "south",
    units: [
      { label: "3 号机组", value: "S3", output: 600 },
      { label: "4 号机组", value: "S4", output: 660 }
    ]
  }
];

const findPlant = (id: string) => plants.find(plant => plant.value === id);
const findUnit = ({ plantId, unitId }: ExperimentUnitQuery) => findPlant(plantId)?.units.find(unit => unit.value === unitId);

export const experimentPlantOptions = plants.map(({ label, value }) => ({ label, value }));
export const experimentUnitOptions = (plantId: string) =>
  findPlant(plantId)?.units.map(({ label, value }) => ({ label, value })) ?? [];
export const experimentUnitLabel = (query: ExperimentUnitQuery) =>
  [findPlant(query.plantId)?.label ?? query.plantId, findUnit(query)?.label ?? query.unitId].join(" · ");

export function queryExperimentCurve(query: ExperimentCurveQuery): ExperimentCurveValue | undefined {
  const unit = findUnit(query);
  const { start, end } = query;
  if (!unit || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= end) return;
  const step = Math.max(1, Math.ceil((end - start) / 96));
  const timestamps = Array.from({ length: Math.ceil((end - start) / step) + 1 }, (_, index) =>
    Math.min(start + index * step, end)
  );
  const output = timestamps.map(time => Number((unit.output * (0.94 + 0.035 * Math.sin(time / 7200))).toFixed(2)));
  const target = timestamps.map(() => unit.output * 0.95);
  return {
    query,
    data: [timestamps, output, target],
    options: {
      title: "机组出力（MW）",
      scales: { x: { time: true } },
      series: [{}, { label: "实际出力", stroke: "#1677ff", width: 2 }, { label: "目标出力", stroke: "#13a075", width: 2 }]
    }
  };
}

export function createDefaultExperimentCurveValue(): ExperimentCurveValue {
  const end = Math.floor(Date.now() / 1000);
  const start = end - 24 * 3600;
  return queryExperimentCurve({ plantId: plants[0].value, unitId: plants[0].units[0].value, start, end })!;
}

export function queryExperimentParameters(query: ExperimentUnitQuery): ExperimentParameterValue | undefined {
  const unit = findUnit(query);
  if (!unit) return;
  const parameters = [
    { name: "机组有功功率", code: "ACTIVE_POWER" },
    { name: "主蒸汽温度", code: "STEAM_TEMP" },
    { name: "主蒸汽压力", code: "STEAM_PRESSURE" },
    { name: "给水流量", code: "FEEDWATER_FLOW" }
  ];
  return {
    query,
    columns: [
      { title: "参数名称", dataIndex: "name", key: "name" },
      { title: "参数编码", dataIndex: "code", key: "code" }
    ],
    dataSource: parameters.map(({ name, code }) => ({ name, code: `${unit.value}_${code}` }))
  };
}
