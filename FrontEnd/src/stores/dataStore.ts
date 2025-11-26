import { defineStore } from "pinia";
import { ref } from "vue";
import axios from "axios";
import * as d3 from "d3";
import ModifyCard from "@/compenents/views/mapView/ModifyCard.vue";

// 存储geojson的内容
export const useGeoData = defineStore("geoData", () => {
  const data = ref<{
    topology: GeoDataType;
    arrows: GeoJSON.FeatureCollection;
    node_total_max: number;
    link_total_max: number;
    sub_total_max: number;
    node_event_max: number;
    link_event_max: number;
    sub_event_max: number;
  } | null>(null); // 存储从后端获取的数据
  const name2IndexMap = ref<{
    nodes: Map<string, number>;
    links: Map<string, number>;
    subcatchments: Map<string, number>;
    ditches: Map<string, number>;
    node2NextNode: Map<string, string>;
    node2Link: Map<string, string>;
  }>({
    nodes: new Map(),
    links: new Map(),
    subcatchments: new Map(),
    ditches: new Map(),
    node2NextNode: new Map(),
    node2Link: new Map(),
  }); // 名字到索引的映射

  const setData = (newData: {
    topology: GeoDataType;
    arrows: GeoJSON.FeatureCollection;
    node_total_max: number;
    link_total_max: number;
    sub_total_max: number;
    node_event_max: number;
    link_event_max: number;
    sub_event_max: number;
  }) => {
    data.value = newData;

    // 建立名字到索引的映射
    data.value.topology.nodes.features.forEach((node, index) => {
      name2IndexMap.value.nodes.set(node.properties.name, index);
    });
    data.value.topology.links.features.forEach((link, index) => {
      name2IndexMap.value.links.set(link.properties.name, index);
    });
    data.value.topology.subcatchments.features.forEach((sub, index) => {
      name2IndexMap.value.subcatchments.set(sub.properties.name, index);
    });
    data.value.topology.ditches.features.forEach((ditch, index) => {
      name2IndexMap.value.ditches.set(ditch.properties.from_node, index);
    });
    data.value.topology.links.features.forEach((link) => {
      name2IndexMap.value.node2NextNode.set(
        link.properties.from_node,
        link.properties.to_node
      );
    });
    data.value.topology.links.features.forEach((link) => {
      name2IndexMap.value.node2Link.set(
        link.properties.from_node,
        link.properties.name
      );
    });
  };

  return {
    data,
    setData,
    name2IndexMap,
  };
});

//存储事件信息数据
export const useEventData = defineStore("eventData", () => {
  const eventsData = ref<{ [key: string]: EventDataType }>({}); // 存储事件数据
  const riskEventsInfo = ref<{
    [key: string]: {
      begin_end: string[];
      value_series: {
        time: string;
        value: number;
      }[];
      riskRank: number;
    };
  }>({}); // 存储当前选中区域的事件信息
  const selectedNodeName = ref<string | null>(null); // 存储当前选中节点的名字
  const activeEventName = ref<string | null>(null); // 存储当前选中的事件名字
  const currentFocalDepth = ref<number>(0); // 存储当前选中节点/线段的深度

  const addEvenetsData = (eventName: string, eventData: EventDataType) => {
    eventsData.value[eventName] = eventData;
  };

  // 获取某一事件的数据
  const getEventsData = async (eventName: string) => {
    try {
      if (!(eventName in eventsData)) {
        const response = await axios.get(
          `http://localhost:4000/get_event/${eventName}`
        );
        eventsData.value[eventName] = response.data;
        // 初始化方案初始值
        useSolutionData().init(eventName);
      }
    } catch (error) {
      console.error("Error fetching event data:", error);
    }
  };

  // 设置当前选中区域事件信息
  const setRiskEventsInfo = (newData: {
    [key: string]: {
      begin_end: string[];
      value_series: {
        time: string;
        value: number;
      }[];
      riskRank: number;
    };
  }) => {
    const entries = Object.entries(newData);
    entries.sort((a, b) => a[1].riskRank - b[1].riskRank);
    riskEventsInfo.value = Object.fromEntries(entries);

    entries.forEach((entry) => {
      getEventsData(entry[0]);
    });
    activeEventName.value = entries[0][0];
    useModeData().changeObserverStyle(activeEventName.value);
  };

  // 设置当前选中节点的名字
  const setSelectedNodeName = (newName: string | null) => {
    selectedNodeName.value = newName;
  };

  // 设置当前选中的事件名字
  const setActiveEventName = (newName: string) => {
    activeEventName.value = newName;
  };

  const clearData = () => {
    eventsData.value = {};
    riskEventsInfo.value = {};
    selectedNodeName.value = null;
    activeEventName.value = null;
    currentFocalDepth.value = 0;
  };

  return {
    eventsData,
    riskEventsInfo,
    selectedNodeName,
    activeEventName,
    addEvenetsData,
    setRiskEventsInfo,
    setSelectedNodeName,
    setActiveEventName,
    clearData,
  };
});

// 存储当前模式
export const useModeData = defineStore("modeData", () => {
  const mode = ref<string>("Observer"); // 存储当前模式
  const observerStyle = ref<string>("total"); // 存储观察者模式的样式

  const changeMode = (newMode: string) => {
    mode.value = newMode;
  };
  const changeObserverStyle = (newStyle: string) => {
    observerStyle.value = newStyle;
  };

  return { mode, changeMode, observerStyle, changeObserverStyle };
});

// 存储当前修改属性信息
export const useModifyData = defineStore("modifyData", () => {
  const data = ref<any>(null);
  const type = ref<string>("");

  const targetLayer = ref<any>(null); // 存储当前选中的层对象
  const geoJSONFeature = ref<GeoJSON.Feature | null>(null); // 存储当前选中的GeoJSON对象

  const clickX = ref<number>(0); // 存储点击的坐标
  const clickY = ref<number>(0);
  const setClickXY = (newXY: number[]) => {
    clickX.value = newXY[0];
    clickY.value = newXY[1];
  };

  const setLayerAndFeature = (newLayer: any, newFeature: GeoJSON.Feature) => {
    targetLayer.value = newLayer;
    geoJSONFeature.value = newFeature;
  };

  const setData = (
    newData: any,
    newType: string,
    newClickXY: number[],
    newMouseEvent: any,
    newGeoJSONFeature: GeoJSON.Feature
  ) => {
    clearData();
    data.value = newData;
    type.value = newType;
    setClickXY(newClickXY);
    setLayerAndFeature(newMouseEvent, newGeoJSONFeature);

    // 保留小数点后三位
    if (newType == "node") {
      data.value.initial_depth = Number(
        data.value.initial_depth
          .toFixed(3)
          .replace(/(\.\d*?)0+$/, "$1")
          .replace(/\.$/, "")
      );
      data.value.current_depth = Number(
        data.value.current_depth
          .toFixed(3)
          .replace(/(\.\d*?)0+$/, "$1")
          .replace(/\.$/, "")
      );
    } else if (newType == "link") {
      data.value.initial_width = Number(
        data.value.initial_width
          .toFixed(3)
          .replace(/(\.\d*?)0+$/, "$1")
          .replace(/\.$/, "")
      );
      data.value.current_width = Number(
        data.value.current_width
          .toFixed(3)
          .replace(/(\.\d*?)0+$/, "$1")
          .replace(/\.$/, "")
      );
      data.value.current_imperviousness = Number(
        data.value.current_imperviousness
      );
    }
  };

  const clearData = () => {
    data.value = null;
    type.value = "";
    clickX.value = 0;
    clickY.value = 0;
    // targetLayer.value = null;
    // geoJSONFeature.value = null;
  };

  // 存储修改的属性
  const changedProperties = ref<{
    subs: Map<string, Record<string, any>>;
    imperviousness: Map<string, Record<string, any>>;
    links: Map<string, Record<string, any>>;
    nodes: Map<string, Record<string, any>>;
    nextNodes: Map<string, Record<string, any>>;
  }>({
    subs: new Map(),
    imperviousness: new Map(),
    links: new Map(),
    nodes: new Map(),
    nextNodes: new Map(),
  });

  // 初始化
  const initChangedProperties = () => {
    changedProperties.value.subs = new Map();
    changedProperties.value.imperviousness = new Map();
    changedProperties.value.links = new Map();
    changedProperties.value.nodes = new Map();
    changedProperties.value.nextNodes = new Map();

    useSolutionData()
      .getSolutionChangedProperties()
      .forEach((item) => {
        const [type, name, attribute, changedValue] = item;
        if (type === "Subcatchment") {
          if (attribute === "current_imperviousness") {
            changedProperties.value.imperviousness.set(type + "." + name, {
              [attribute]: changedValue,
            });
          } else if (attribute === "current_outlet") {
            changedProperties.value.subs.set(type + "." + name, {
              [attribute]: changedValue,
            });
          }
        } else if (type === "Conduit") {
          changedProperties.value.links.set(type + "." + name, {
            [attribute]: changedValue,
          });
        } else if (type === "Junction" || type === "storageunit") {
          if (attribute === "current_depth") {
            changedProperties.value.nodes.set(type + "." + name, {
              [attribute]: changedValue,
            });
          } else if (attribute === "current_outlet") {
            changedProperties.value.nextNodes.set(type + "." + name, {
              [attribute]: changedValue,
            });
          }
        }
      });
  };

  const clearChangedProperties = () => {
    changedProperties.value = {
      subs: new Map(),
      imperviousness: new Map(),
      links: new Map(),
      nodes: new Map(),
      nextNodes: new Map(),
    };
  };

  const hasChangedProperty = () => {
    return (
      changedProperties.value.subs.size > 0 ||
      changedProperties.value.imperviousness.size > 0 ||
      changedProperties.value.links.size > 0 ||
      changedProperties.value.nodes.size > 0 ||
      changedProperties.value.nextNodes.size > 0
    );
  };

  const updateNodeDepth = () => {
    // 属性恢复了 从列表中移除
    if (data.value.current_depth == data.value.initial_depth) {
      changedProperties.value.nodes.delete(
        data.value.type + "." + data.value.name
      );
    } else if (data.value.current_depth != data.value.initial_depth) {
      //属性修改了 加到列表中
      changedProperties.value.nodes.set(
        data.value.type + "." + data.value.name,
        { current_depth: data.value.current_depth as number }
      );
    } else {
      //没变化
      return;
    }
  };
  const updateNodeNext = () => {
    // 属性恢复了 从列表中移除
    if (data.value.current_outlet == data.value.initial_outlet) {
      changedProperties.value.nextNodes.delete(
        data.value.type + "." + data.value.name
      );
    } else if (data.value.current_outlet != data.value.initial_outlet) {
      //属性修改了 加到列表中
      changedProperties.value.nextNodes.set("Junction." + data.value.name, {
        current_outlet: data.value.current_outlet as string,
      });
    } else {
      //没变化
      return;
    }
  };
  const updateLinkWidth = () => {
    // 属性恢复了 从列表中移除
    if (data.value.current_width == data.value.initial_width) {
      changedProperties.value.links.delete(
        data.value.type + "." + data.value.name
      );
    } else if (data.value.current_width != data.value.initial_width) {
      //属性修改了 加到列表中
      changedProperties.value.links.set(
        data.value.type + "." + data.value.name,
        { current_width: data.value.current_width as number }
      );
    } else {
      //没变化
      return;
    }
  };
  const updateSubOutlet = () => {
    // 属性恢复了 从列表中移除
    if (data.value.current_outlet == data.value.initial_outlet) {
      changedProperties.value.subs.delete(
        data.value.type + "." + data.value.name
      );
    } else if (data.value.current_outlet != data.value.initial_outlet) {
      //属性修改了 加到列表中
      changedProperties.value.subs.set(
        data.value.type + "." + data.value.name,
        { current_outlet: data.value.current_outlet as string }
      );
    } else {
      //没变化
      return;
    }
  };
  const updateSubImperviousness = () => {
    // 属性恢复了 从列表中移除
    if (
      data.value.current_imperviousness == data.value.initial_imperviousness
    ) {
      changedProperties.value.imperviousness.delete(
        data.value.type + "." + data.value.name
      );
    } else if (
      data.value.current_imperviousness != data.value.initial_imperviousness
    ) {
      //属性修改了 加到列表中
      changedProperties.value.imperviousness.set(
        "Subcatchment" + "." + data.value.name,
        { current_imperviousness: data.value.current_imperviousness as string }
      );
    } else {
      //没变化
      return;
    }
  };

  // 将修改的属性值传给后端
  const simulate = async () => {
    try {
      const simulateData = {
        eventName: useEventData().activeEventName,
        // targetObject: {
        //   nodes: [],
        //   links: [],
        //   subcatchments: [],
        // },
        changedInf: [] as [string, string, string, string | number][],
      };

      for (const [key, value] of changedProperties.value.nodes) {
        const [type, name] = key.split(".");
        // simulateData.targetObject.nodes.push(name);
        for (const [attribute, changedValue] of Object.entries(value)) {
          simulateData.changedInf.push([
            type,
            name,
            attribute,
            changedValue as string | number,
          ]);
        }
      }
      for (const [key, value] of changedProperties.value.nextNodes) {
        const [type, name] = key.split(".");
        // simulateData.targetObject.nextNodes.push(name);
        for (const [attribute, changedValue] of Object.entries(value)) {
          simulateData.changedInf.push([
            type,
            name,
            attribute,
            changedValue as string | number,
          ]);
        }
      }
      for (const [key, value] of changedProperties.value.links) {
        const [type, name] = key.split(".");
        // data.targetObject.links.push(name);
        for (const [attribute, changedValue] of Object.entries(value)) {
          simulateData.changedInf.push([
            type,
            name,
            attribute,
            changedValue as string | number,
          ]);
        }
      }
      for (const [key, value] of changedProperties.value.subs) {
        const [type, name] = key.split(".");
        // data.targetObject.subcatchments.push(name);
        for (const [attribute, changedValue] of Object.entries(value)) {
          simulateData.changedInf.push([
            type,
            name,
            attribute,
            changedValue as string | number,
          ]);
        }
      }
      for (const [key, value] of changedProperties.value.imperviousness) {
        const [type, name] = key.split(".");
        // data.targetObject.subcatchments.push(name);
        for (const [attribute, changedValue] of Object.entries(value)) {
          simulateData.changedInf.push([
            type,
            name,
            attribute,
            changedValue as string | number,
          ]);
        }
      }

      const solutionData = useSolutionData();
      // 开始模拟
      solutionData.isSimulating = true;
      // 新增一个空方案
      useSolutionData().newSolution(simulateData.changedInf);
      // 像后端发送请求
      const response = await axios.post(
        "http://localhost:4000/change_property",
        simulateData,
        {
          headers: {
            "Content-Type": "application/json", // 确保发送 JSON 数据
          },
        }
      );
      // 设置新增的方案
      useSolutionData().updateLastSolution(response.data.risk_results);
      useEventData().addEvenetsData(
        useEventData().activeEventName +
          "_" +
          (useSolutionData().getCurrentEventSolutionData().length - 1),
        response.data.event_data
      );
      // 模拟完成
      solutionData.isSimulating = false;
    } catch (error) {
      console.error("Error fetching results:", error);
    }
  };

  return {
    data,
    type,
    clickX,
    clickY,
    targetLayer,
    geoJSONFeature,
    changedProperties,
    setData,
    clearData,
    hasChangedProperty,
    initChangedProperties,
    clearChangedProperties,
    updateNodeDepth,
    updateNodeNext,
    updateLinkWidth,
    updateSubOutlet,
    updateSubImperviousness,
    simulate,
  };
});

// 存储当前地图的坐标
export const useMapLocationData = defineStore("mapLocationData", () => {
  const mapBounds = ref<L.LatLngBounds | null>(null); // 存储当前地图的边界
  const setMapBounds = (newBounds: L.LatLngBounds) => {
    mapBounds.value = newBounds;
  };

  return { mapBounds, setMapBounds };
});

// 存储地图信息
export const useMapHighlightData = defineStore("mapHighlightData", () => {
  const highlightData = ref<string[] | null>(null); // 存储当前高亮的数据
  const highlightType = ref<string>(""); // 存储当前高亮的数据类型
  const isHighlight = ref<boolean>(false); // 存储当前是否高亮

  const setHighlightData = (newData: any, newType: string) => {
    highlightData.value = newData;
    highlightType.value = newType;
    isHighlight.value = true;
  };

  const clearData = () => {
    // highlightData.value = null;
    // highlightType.value = "";
    isHighlight.value = false;
  };

  return {
    highlightData,
    highlightType,
    isHighlight,
    setHighlightData,
    clearData,
  };
});

// 存储方案高亮信息
export const useSolutionBarHighlightData = defineStore(
  "solutionBarHighlightData",
  () => {
    const isSolutionNodeHighlight = ref<boolean>(false); // 存储当前是否高亮方案节点
    const highlightNodeIdx = ref<number>(-1); // 当前选中的节点索引

    const setSolutionNodeHighlight = (newIdx: number) => {
      highlightNodeIdx.value = newIdx;
      isSolutionNodeHighlight.value = true;
    };

    const clearSolutionNodeHighlight = () => {
      isSolutionNodeHighlight.value = false;
    };

    return {
      isSolutionNodeHighlight,
      highlightNodeIdx,
      setSolutionNodeHighlight,
      clearSolutionNodeHighlight,
    };
  }
);

// 存储框选区域相关信息
export const useSelectedRegionData = defineStore("selectedRegionData", () => {
  const isSelectRegion = ref<boolean>(false); // 存储是否选择区域模式
  const isSelectedEnd = ref<boolean>(false); // 存储是否选择区域完全
  const selectedPoints = ref<Point[]>([]); //选择的点坐标
  const selectedPointsName = ref<string[]>([]); // 选择的点名字
  const convexHullPoints = ref<Point[]>([]); //凸包点坐标
  interface Point {
    lng: number;
    lat: number;
  }

  const setIsSelectRegion = (newIsSelectRegion: boolean) => {
    isSelectRegion.value = newIsSelectRegion;
  };

  // 获取选择区域的风险事件
  const getSelectedPointsRiskEvents = async () => {
    try {
      const response = await axios.post(
        "http://localhost:4000/get_riskevents",
        selectedPointsName.value
      );
      const res = response.data;
      useEventData().setRiskEventsInfo(res);
    } catch (error) {
      console.error("Error fetching risk events data:", error);
    }
  };

  return {
    isSelectRegion,
    selectedPoints,
    selectedPointsName,
    convexHullPoints,
    setIsSelectRegion,
    getSelectedPointsRiskEvents,
    isSelectedEnd,
  };
});

// 存储方案相关信息
export const useSolutionData = defineStore("soulutionData", () => {
  const isSimulating = ref<boolean>(false); // 存储是否模拟中
  const solutionIdx = ref<number>(0); // 存储当前方案索引
  const isInitSolution = ref<boolean>(false); // 存储是否初始化方案
  const solutionData = ref<{
    [key: string]: simulateResponse[];
  }>({}); // 存储当前方案数据
  const solutionChangedProperties = ref<{
    [key: string]: [string, string, string, string | number][][];
  }>({}); // 存储每个方案中修改的属性
  const isMouseHover = ref<boolean>(false); // 鼠标是否悬浮
  const mouseHoverIndex = ref<number>(0); // 鼠标悬浮方案索引
  const mouseHoverOldMode = ref<string>("Observer"); // 鼠标悬浮之前的模式
  const sortIndex = ref<string[]>(null); // 对方案排序的顺序
  const solutionLinks = ref<number[][]>([]); // 存储每个方案的link索引
  const refreshKey = ref<number>(0); // 刷新方案数据时，刷新key

  // 初始化，设置每个事件的初始值
  const init = (eventName: string) => {
    const initData: simulateResponse = {
      links: [],
      nodes: [],
      subcatchments: [],
    };
    useGeoData().data.topology.nodes.features.forEach((node) => {
      if (
        node.properties?.type === "Junction" ||
        node.properties?.type === "storageunit"
      ) {
        initData.nodes[node.properties.name] =
          node.properties.riskDuration[eventName];
      } else {
        initData.nodes[node.properties.name] = 0;
      }
    });
    useGeoData().data.topology.links.features.forEach((link) => {
      if (link.properties?.type === "Conduit") {
        initData.links[link.properties.name] =
          link.properties.riskDuration[eventName];
      } else {
        initData.links[link.properties.name] = 0;
      }
    });
    useGeoData().data.topology.subcatchments.features.forEach((sub) => {
      initData.subcatchments[sub.properties.name] =
        sub.properties.riskDuration[eventName];
    });
    solutionData.value[eventName] = [initData];
    solutionChangedProperties.value[eventName] = [[]];
    solutionLinks.value = [[]];

    if (Object.keys(solutionData.value).length === 3) {
      isInitSolution.value = true;
    }
  };

  const clearData = () => {
    setCurrentSolutionProperties(solutionIdx.value, 0);
    useModifyData().initChangedProperties();
    useModifyData().clearChangedProperties();
    solutionIdx.value = 0;
    isInitSolution.value = false;
    solutionData.value = {};
    solutionChangedProperties.value = {};
    sortIndex.value = null;
  };

  const setInitialProperties = (
    oldChangedProperties: [string, string, string, string | number][]
  ) => {
    oldChangedProperties.forEach(([type, name, attribute, value]) => {
      if (type === "Junction" || type === "storageunit") {
        if (attribute === "current_depth") {
          const nodeIdx = useGeoData().name2IndexMap.nodes.get(name);
          if (nodeIdx != undefined) {
            const node = useGeoData().data.topology.nodes.features[nodeIdx];
            node.properties.current_depth = node.properties.initial_depth;
          }
        } else if (attribute === "current_outlet") {
          const fromNode = name;
          const linkName = useGeoData().name2IndexMap.node2Link.get(fromNode);
          const linkIdx = useGeoData().name2IndexMap.links.get(linkName);

          if (linkIdx != undefined) {
            // 还原link的to_node和坐标
            const link = useGeoData().data.topology.links.features[linkIdx];
            link.properties.to_node = link.properties.initial_to_node;
            const toNode = useGeoData().data.topology.nodes.features.find(
              (node) => node.properties?.name === link.properties.to_node
            );
            link.geometry.coordinates[1] = toNode.geometry.coordinates;

            // 还原arrow的to_node和坐标
            const arrow = useGeoData().data.arrows.features[linkIdx];
            arrow.properties.to_node = arrow.properties.initial_to_node;
            arrow.geometry.coordinates = arrow.geometry.initial_coordinates;
          }
        }
      } else if (type === "Conduit") {
        const linkIdx = useGeoData().name2IndexMap.links.get(name);
        if (linkIdx != undefined) {
          const link = useGeoData().data.topology.links.features[linkIdx];
          link.properties.current_width = link.properties.initial_width;
        }
      } else if (type === "Subcatchment") {
        if (attribute === "current_outlet") {
          const subIdx = useGeoData().name2IndexMap.subcatchments.get(name);
          if (subIdx != undefined) {
            const sub =
              useGeoData().data.topology.subcatchments.features[subIdx];
            sub.properties.current_outlet = sub.properties.initial_outlet;

            const ditchIdx = useGeoData().name2IndexMap.ditches.get(name);
            if (ditchIdx != undefined) {
              const ditch =
                useGeoData().data.topology.ditches.features[ditchIdx];
              ditch.properties.to_node = sub.properties.initial_outlet;

              const outletIdx = useGeoData().name2IndexMap.nodes.get(
                sub.properties.initial_outlet
              );
              const outlet =
                useGeoData().data.topology.nodes.features[outletIdx];
              ditch.geometry.coordinates[1] = outlet.geometry.coordinates;
            }
          }
        } else if (attribute === "current_imperviousness") {
          const subIdx = useGeoData().name2IndexMap.subcatchments.get(name);
          if (subIdx != undefined) {
            const sub =
              useGeoData().data.topology.subcatchments.features[subIdx];
            sub.properties.current_imperviousness =
              sub.properties.initial_imperviousness;
          }
        }
      }
    });
  };

  const setCurrentProperties = (
    currentChangedProperties: [string, string, string, string | number][]
  ) => {
    currentChangedProperties.forEach(([type, name, attribute, value]) => {
      if (type === "Junction" || type === "storageunit") {
        if (attribute === "current_depth") {
          const nodeIdx = useGeoData().name2IndexMap.nodes.get(name);
          if (nodeIdx != undefined) {
            const node = useGeoData().data.topology.nodes.features[nodeIdx];
            node.properties[attribute] = value;
          }
        } else if (attribute === "current_outlet") {
          // 获取link的下标
          const fromNodeIdx = useGeoData().name2IndexMap.nodes.get(
            name as string
          );
          const toNodeIdx = useGeoData().name2IndexMap.nodes.get(
            value as string
          );
          const fromNode =
            useGeoData().data.topology.nodes.features[fromNodeIdx];
          const toNode = useGeoData().data.topology.nodes.features[toNodeIdx];
          const linkName = useGeoData().name2IndexMap.node2Link.get(name);
          const linkIdx = useGeoData().name2IndexMap.links.get(linkName);

          if (linkIdx != undefined) {
            // 修改link的to_node和坐标
            const link = useGeoData().data.topology.links.features[linkIdx];
            link.properties.to_node = value;
            link.geometry.coordinates[1] = toNode.geometry.coordinates;

            // 修改arrow的to_node和坐标
            const arrow = useGeoData().data.arrows.features[linkIdx];
            arrow.properties.to_node = value;

            const point1 = fromNode.geometry.coordinates;
            const point2 = toNode.geometry.coordinates;
            const x_diff = (point2[0] - point1[0]) / 3;
            const y_diff = (point2[1] - point1[1]) / 3;
            const arrowNode1 = [point1[0] + x_diff, point1[1] + y_diff];
            const arrowNode2 = [point2[0] - x_diff, point2[1] - y_diff];

            arrow.geometry.coordinates = [arrowNode1, arrowNode2];
          }
        }
      } else if (type === "Conduit") {
        const linkIdx = useGeoData().name2IndexMap.links.get(name);
        if (linkIdx != undefined) {
          const link = useGeoData().data.topology.links.features[linkIdx];
          link.properties[attribute] = value;
        }
      } else if (type === "Subcatchment") {
        if (attribute === "current_outlet") {
          const subIdx = useGeoData().name2IndexMap.subcatchments.get(name);
          if (subIdx != undefined) {
            const sub =
              useGeoData().data.topology.subcatchments.features[subIdx];
            sub.properties[attribute] = value;

            const ditchIdx = useGeoData().name2IndexMap.ditches.get(name);
            if (ditchIdx != undefined) {
              const ditch =
                useGeoData().data.topology.ditches.features[ditchIdx];
              ditch.properties.to_node = value;

              const outletIdx = useGeoData().name2IndexMap.nodes.get(value);
              const outlet =
                useGeoData().data.topology.nodes.features[outletIdx];
              ditch.geometry.coordinates[1] = outlet.geometry.coordinates;
            }
          }
        } else if (attribute === "current_imperviousness") {
          const subIdx = useGeoData().name2IndexMap.subcatchments.get(name);
          if (subIdx != undefined) {
            const sub =
              useGeoData().data.topology.subcatchments.features[subIdx];
            sub.properties[attribute] = value;
          }
        }
      }
    });
  };

  // 设置当前方案的修改参数
  const setCurrentSolutionProperties = async (
    oldIdx: number,
    newIdx: number,
    isMouseCancelHover: boolean = false
  ) => {
    const oldChangedProperties =
      solutionChangedProperties.value[useEventData().activeEventName as string][
        oldIdx
      ]; // 原来参数
    const currentChangedProperties =
      solutionChangedProperties.value[useEventData().activeEventName as string][
        newIdx
      ]; // 现在参数

    await setInitialProperties(oldChangedProperties); // 还原初始参数
    await setCurrentProperties(currentChangedProperties); // 设置当前参数
  };
  // 设置当前索引
  const setSolutionIdx = async (newIdx: number) => {
    const oldIdx = solutionIdx.value;
    if (newIdx === oldIdx) {
      return;
    }
    await onSolutionCancelHover(newIdx);

    solutionIdx.value = newIdx;
    await setCurrentSolutionProperties(oldIdx, newIdx); // 设置当前方案的修改参数
    useModifyData().initChangedProperties(); // 初始化修改参数

    useModeData().changeMode("Observer"); // 回到观察者模式
    useModeData().changeObserverStyle(useEventData().activeEventName); // 重新设置当前事件

    refreshKey.value++;
  };
  const setSolutionIdxWithOldIdx = async (newIdx: number, oldIdx: number) => {
    solutionIdx.value = newIdx;
    await setCurrentSolutionProperties(oldIdx, newIdx); // 设置当前方案的修改参数
    useModifyData().initChangedProperties(); // 初始化修改参数

    refreshKey.value++;
  };

  // 获取当前事件对应的方案数据
  const getCurrentEventSolutionData = () => {
    return solutionData.value[useEventData().activeEventName as string];
  };

  // 获取当前方案的修改参数
  const getSolutionChangedProperties = () => {
    return solutionChangedProperties.value[
      useEventData().activeEventName as string
    ][solutionIdx.value];
  };

  // 获取指定方案的修改参数
  const getSolutionChangedPropertiesByIdx = (index: number) => {
    return solutionChangedProperties.value[
      useEventData().activeEventName as string
    ][index];
  };

  // 获取当前方案的风险值
  const getRiskValueData = (index: number) => {
    const names = useSelectedRegionData().selectedPointsName;
    const solution = getCurrentEventSolutionData()[index].nodes;
    const riskValues = [];
    Object.entries(solution).forEach(([name, risk]) => {
      if (names.includes(name)) {
        riskValues.push({
          name: name,
          risk: risk,
        });
      }
    });
    // 如果之前没有排序过，排序并记录顺序
    if (sortIndex.value === null) {
      riskValues.sort((a, b) => {
        return b.risk - a.risk;
      });
      sortIndex.value = riskValues.map((item) => item.name);
    } else {
      // 如果排序过，则按之前记录进行排序
      riskValues.sort((a, b) => {
        const aIndex = sortIndex.value.indexOf(a.name);
        const bIndex = sortIndex.value.indexOf(b.name);
        return aIndex - bIndex;
      });
    }
    return riskValues;
  };

  // 新增一个方案空壳
  const newSolution = (
    simulateData: [string, string, string, string | number][]
  ) => {
    const currentEventSoulutionData = getCurrentEventSolutionData(); // 获取当前事件对应方案
    currentEventSoulutionData.push({} as simulateResponse); // 添加空方案
    solutionChangedProperties.value[
      useEventData().activeEventName as string
    ].push(simulateData); // 存储该方案修改的参数
    if (solutionLinks.value.length < currentEventSoulutionData.length) {
      solutionLinks.value.push([]);
    }
    solutionLinks.value[solutionIdx.value].push(
      currentEventSoulutionData.length - 1
    );
    refreshKey.value++;
  };

  // 更新最后模拟的方案数据，从后端获取模拟数据后调用
  const updateLastSolution = (newSolution: simulateResponse[]) => {
    const currentEventSoulutionData = getCurrentEventSolutionData(); // 获取当前事件对应方案
    currentEventSoulutionData.pop(); // 删除最后一个空壳方案
    currentEventSoulutionData.push(newSolution); // 添加方案

    setSolutionIdxWithOldIdx(
      solutionIdx.value,
      currentEventSoulutionData.length - 1
    ); // 恢复当前方案初始值
  };

  // 新增方案
  const addSolution = (
    newSolution: simulateResponse[],
    simulateData: [string, string, string, string | number][]
  ) => {
    // console.log(newSolution, simulateData);
    const currentEventSoulutionData = getCurrentEventSolutionData(); // 获取当前事件对应方案
    currentEventSoulutionData.push(newSolution); // 添加方案
    solutionChangedProperties.value[
      useEventData().activeEventName as string
    ].push(simulateData); // 存储该方案修改的参数
    setSolutionIdxWithOldIdx(
      solutionIdx.value,
      currentEventSoulutionData.length - 1
    ); // 恢复当前方案初始值
    if (solutionLinks.value.length < currentEventSoulutionData.length) {
      solutionLinks.value.push([]);
    }
    solutionLinks.value[solutionIdx.value].push(
      currentEventSoulutionData.length - 1
    );
  };

  // 删除方案
  const deleteSolution = (index: number) => {
    if (index === 0) {
      return;
    }
    if (mouseHoverIndex.value !== -1) {
      onSolutionCancelHover(mouseHoverIndex.value);
    }
    if (solutionIdx.value !== 0) {
      setSolutionIdx(0);
    }
    // 递归删除子方案
    for (let i = solutionLinks.value[index].length - 1; i >= 0; i--) {
      deleteSolution(solutionLinks.value[index][i]);
    }
    const currentEventSoulutionData = getCurrentEventSolutionData();
    currentEventSoulutionData.splice(index, 1);

    // 更新 solutionLinks
    for (let i = 0; i < solutionLinks.value.length; i++) {
      solutionLinks.value[i] = solutionLinks.value[i]
        .filter((item) => item !== index) // 先过滤掉要删除的索引
        .map((item) => (item > index ? item - 1 : item)); // 然后调整大于删除索引的值
    }

    // 删除solutionLinks中对应的索引
    solutionLinks.value.splice(index, 1);

    // 更新 solutionChangedProperties
    const activeEventName = useEventData().activeEventName as string;
    solutionChangedProperties.value[activeEventName].splice(index, 1);
    refreshKey.value++;
  };

  // 获取当前方案中的risk value
  const getRiskValue = (name: string, type: string) => {
    const currentSolution = getCurrentEventSolutionData()[solutionIdx.value];
    if (type === "node") {
      return currentSolution.nodes[name];
    } else if (type === "link") {
      return currentSolution.links[name];
    } else if (type === "subcatchment") {
      if (currentSolution.subs[name] != undefined) {
        return currentSolution.subs[name];
      }
    }
    return 0;
  };

  // 鼠标悬浮在方案上
  const onSolutionHover = (hoverIdx: number) => {
    if (hoverIdx === mouseHoverIndex.value) {
      return;
    }

    setCurrentSolutionProperties(solutionIdx.value, hoverIdx); // 设置悬浮方案的修改参数

    isMouseHover.value = true;
    mouseHoverIndex.value = hoverIdx;

    refreshKey.value++;
  };

  // 鼠标取消悬浮在方案上
  const onSolutionCancelHover = async (hoverIdx: number) => {
    await setCurrentSolutionProperties(hoverIdx, solutionIdx.value, true); // 设置当前方案的修改参数

    isMouseHover.value = false;
    mouseHoverIndex.value = -1;

    refreshKey.value++;
  };

  return {
    isSimulating,
    solutionIdx,
    solutionData,
    isInitSolution,
    refreshKey,
    isMouseHover,
    mouseHoverIndex,
    solutionLinks,
    init,
    setSolutionIdx,
    setInitialProperties,
    setCurrentProperties,
    getCurrentEventSolutionData,
    getSolutionChangedProperties,
    getSolutionChangedPropertiesByIdx,
    getRiskValueData,
    newSolution,
    updateLastSolution,
    addSolution,
    deleteSolution,
    getRiskValue,
    clearData,
    onSolutionHover,
    onSolutionCancelHover,
  };
});
