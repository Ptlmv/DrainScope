import { defineStore } from "pinia";
import { ref } from "vue";
import { useEventData } from "./dataStore";
import axios from "axios";

export const useTopologyData = defineStore("topologyData", () => {
  // 坐标转换函数
  const lonLat2Mercator = (lonlat: number[]) => {
    let mercator = [0, 0];
    let earthRad = 6378137.0;
    mercator[0] = ((lonlat[0] * Math.PI) / 180) * earthRad;
    let a = (lonlat[1] * Math.PI) / 180;
    mercator[1] =
      (earthRad / 2) * Math.log((1.0 + Math.sin(a)) / (1.0 - Math.sin(a)));
    return mercator;
  };
  const mercator2lonlat = (mercator: number[]) => {
    let lonlat = [0, 0];
    let x = (mercator[0] / 20037508.34) * 180;
    let y = (mercator[1] / 20037508.34) * 180;
    y =
      (180 / Math.PI) *
      (2 * Math.atan(Math.exp((y * Math.PI) / 180)) - Math.PI / 2);
    lonlat[0] = x;
    lonlat[1] = y;
    return lonlat;
  };

  // 简单的拓朴结构数据，从后端获取topology_mini_pro.json
  const topologyData = ref<TopologyDataType | null>(null);
  const setTopologyData = (newData: TopologyDataType) => {
    // // 将坐标系由EPSG:4326转为EPSG:3857
    // for (const key in newData.nodes) {
    //   const node = newData.nodes[key];
    //   node.lon_lat = lonLat2Mercator(node.lon_lat);
    // }
    // for (const key in newData.subcatchments) {
    //   const sub = newData.subcatchments[key];
    //   sub.lon_lat = lonLat2Mercator(sub.lon_lat);
    // }
    topologyData.value = newData;
  };

  const isGetResults = ref<boolean>(false);
  const resultsKey = ref<number>(0);
  const results: TraceResultType = {
    nodes: {},
    links: {},
    subcatchments: {},
  };

  const flow_benchmark = 0.125;
  const traceUpDownSteam = (targetNode: string, eventName: string) => {
    if (!topologyData.value) return null;

    // 清空results
    results.nodes = {};
    results.links = {};
    results.subcatchments = {};

    // 获取目前选中的事件数据
    const eventData = useEventData().eventsData[eventName];

    const visitedNode = new Set<string>();
    const visitedLink = new Set<string>();

    const links = topologyData.value.links;
    const nodes = topologyData.value.nodes;
    const subs = topologyData.value.subcatchments;
    const riskTimeIdxs: number[] = eventData.nodes[targetNode].depth.value
      .map((v, i) => (v >= 0.98 * nodes[targetNode].depth! ? i : -1))
      .filter((i) => i !== -1);

    // 记录下游的相关节点
    const downQueue: string[] = [targetNode];
    // 额外记录最深的节点
    const depths: { [node: string]: number } = { [targetNode]: 0 };
    let deepestNodes: string[] = [targetNode]; // 存储深度最深的节点数组
    let maxDepth = 0;
    while (downQueue.length > 0) {
      const currentNode = downQueue.shift()!;
      const currentDepth = depths[currentNode];
      for (const link of nodes[currentNode].out_link) {
        let flow = 0;
        for (const timeIdx of riskTimeIdxs) {
          flow += eventData.links[link].flow.value[timeIdx];
        }
        flow /= riskTimeIdxs.length;
        // console.log(link, flow);
        const nextNode = links[link].to_node;

        if (!(nextNode in depths) && flow < 0) {
          depths[nextNode] = currentDepth + 1; // 设置下一个节点的深度
          downQueue.push(nextNode);

          // 检查是否是更深的节点
          if (depths[nextNode] > maxDepth) {
            maxDepth = depths[nextNode]; // 更新最大深度
            deepestNodes = [nextNode]; // 重置为当前节点
          } else if (depths[nextNode] === maxDepth) {
            deepestNodes.push(nextNode); // 添加当前节点到深度最深节点数组
          }
        }
      }
    }

    const queue: string[] = [deepestNodes[0]];

    // let nodeNum = 0;
    // let subNum = 0;
    // let linkNum = 0;
    let arrive_targetNode = false;
    // 遍历上游的节点和管道以及子汇水区: (逻辑是只取上游直连targetNode的管道与节点，其他先不管)
    while (queue.length > 0) {
      const currentNode = queue.shift()!;
      if (visitedNode.has(currentNode)) continue;

      visitedNode.add(currentNode);
      if (currentNode == targetNode) arrive_targetNode = true;

      let current_total_inflow = 0;
      let current_total_outflow = 0;
      let current_total_lateral_inflow = 0;
      let current_total_link_inflow = 0;
      let k_outflow = 1;
      let k_inflow = 1;
      for (const timeIdx of riskTimeIdxs) {
        current_total_inflow +=
          eventData.nodes[currentNode].lateral_inflow.value[timeIdx];
        current_total_lateral_inflow +=
          eventData.nodes[currentNode].lateral_inflow.value[timeIdx];
      }
      for (const link of nodes[currentNode].in_link) {
        let flow = 0;
        for (const timeIdx of riskTimeIdxs) {
          flow += eventData.links[link].flow.value[timeIdx];
        }
        const previousNode = links[link].from_node;
        if (flow >= 0) {
          if (
            !(
              nodes[previousNode].in_link.length == 0 &&
              nodes[previousNode].subcatchment.length == 0
            )
          )
            current_total_inflow += flow;
        } else {
          if (link in results.links) {
            let r =
              (results.links[link].flow_value *
                flow_benchmark *
                riskTimeIdxs.length) /
              flow;
            k_outflow = r > 1 ? r : 1;
          }
          current_total_outflow -= flow;
        }
      }
      for (const link of nodes[currentNode].out_link) {
        let flow = 0;
        for (const timeIdx of riskTimeIdxs) {
          flow += eventData.links[link].flow.value[timeIdx];
        }
        if (flow > 0) {
          if (link in results.links) {
            let r =
              (results.links[link].flow_value *
                flow_benchmark *
                riskTimeIdxs.length) /
              flow;
            k_outflow = r > 1 ? r : 1;
          }
          current_total_outflow += flow;
        } else {
          current_total_inflow -= flow;
        }
      }
      current_total_link_inflow =
        current_total_inflow - current_total_lateral_inflow;

      current_total_inflow /= riskTimeIdxs.length;
      current_total_lateral_inflow /= riskTimeIdxs.length;
      current_total_link_inflow /= riskTimeIdxs.length;
      current_total_outflow /= riskTimeIdxs.length;

      let k_current_total_outflow = k_outflow * current_total_outflow;
      let k_current_total_inflow = current_total_inflow;

      if (
        k_current_total_inflow < k_current_total_outflow &&
        current_total_inflow != 0
      ) {
        k_inflow = k_current_total_outflow / k_current_total_inflow;
        k_current_total_inflow = k_current_total_outflow;
      }

      let total_outflow_value = k_current_total_outflow / flow_benchmark;
      let total_inflow_value = k_current_total_inflow / flow_benchmark;

      // nodeNum += 1;
      results.nodes[currentNode] = {
        total_inflow_value: total_inflow_value,
        total_outflow_value: total_outflow_value,
        lon_lat: nodes[currentNode].lon_lat,
      };

      // 遍历子汇水区
      let total_runoff = 0;
      for (const sub of nodes[currentNode].subcatchment) {
        // 没有除以length
        for (const timeIdx of riskTimeIdxs) {
          total_runoff += eventData.subs[sub].runoff.value[timeIdx];
        }
      }

      for (const sub of nodes[currentNode].subcatchment) {
        let runoff = 0;
        for (const timeIdx of riskTimeIdxs) {
          runoff += eventData.subs[sub].runoff.value[timeIdx];
        }

        // subNum += 1;
        results.subcatchments[sub] = {
          // re_name: "sub" + subNum,
          outlet: currentNode,
          flow_value:
            total_runoff != 0
              ? (runoff / total_runoff) *
                ((k_inflow * current_total_lateral_inflow) / flow_benchmark)
              : 0,
          lon_lat: subs[sub].lon_lat,
        };
      }

      // 遍历上游link
      for (const link of nodes[currentNode].in_link) {
        if (visitedLink.has(link)) continue;
        visitedLink.add(link);

        let flow = 0;
        for (const timeIdx of riskTimeIdxs) {
          flow += eventData.links[link].flow.value[timeIdx];
        }
        flow /= riskTimeIdxs.length;
        let flow_value = flow / flow_benchmark;

        const previousNode = links[link].from_node;
        if (
          nodes[previousNode].in_link.length == 0 &&
          nodes[previousNode].subcatchment.length == 0
        ) {
          visitedNode.add(previousNode);
          visitedLink.add(link);
        } else {
          if (flow >= 0) {
            flow_value *= k_inflow;
          } else {
            flow_value *= k_outflow;
          }

          results.links[link] = {
            flow_value: flow_value,
            from_node: previousNode,
            to_node: currentNode,
          };

          if (arrive_targetNode && flow < 0) {
            results.nodes[previousNode] = {
              lon_lat: nodes[previousNode].lon_lat,
            };
          } else {
            queue.push(previousNode);
          }
        }
      }

      // 遍历下游link
      if (!deepestNodes.includes(currentNode)) {
        for (const link of nodes[currentNode].out_link) {
          if (visitedLink.has(link)) continue;
          visitedLink.add(link);

          let flow = 0;
          for (const timeIdx of riskTimeIdxs) {
            flow += eventData.links[link].flow.value[timeIdx];
          }
          flow /= riskTimeIdxs.length;
          let flow_value = flow / flow_benchmark;

          const nextNode = links[link].to_node;

          if (flow < 0) {
            flow_value *= k_inflow;
          } else {
            flow_value *= k_outflow;
          }

          results.links[link] = {
            flow_value: flow_value,
            from_node: currentNode,
            to_node: nextNode,
          };
          queue.push(nextNode);
        }
      } else {
        for (const link of nodes[currentNode].out_link) {
          let flow = 0;
          for (const timeIdx of riskTimeIdxs) {
            flow += eventData.links[link].flow.value[timeIdx];
          }
          flow /= riskTimeIdxs.length;
          let flow_value = flow / flow_benchmark;

          const nextNode = links[link].to_node;
          if (flow < 0) {
            flow_value *= k_inflow;
          } else {
            flow_value *= k_outflow;
          }
          results.nodes[nextNode] = {
            lon_lat: nodes[nextNode].lon_lat,
          };

          results.links[link] = {
            flow_value: flow_value,
            from_node: currentNode,
            to_node: nextNode,
          };
        }
      }
    }

    isGetResults.value = true;
    resultsKey.value++;
    // console.log(results);

    setMinMaxLonLat();
  };

  const minMaxLonLat = ref<number[][]>([[], []]);
  const setMinMaxLonLat = () => {
    let minX = Number.MAX_SAFE_INTEGER;
    let maxX = Number.MIN_SAFE_INTEGER;
    let minY = Number.MAX_SAFE_INTEGER;
    let maxY = Number.MIN_SAFE_INTEGER;
    // 计算四个角的点坐标
    for (let key in results.nodes) {
      const x = topologyData.value!.nodes[key].lon_lat[0];
      const y = topologyData.value!.nodes[key].lon_lat[1];
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    for (let key in results.subcatchments) {
      const x = topologyData.value!.subcatchments[key]["lon_lat"][0];
      const y = topologyData.value!.subcatchments[key]["lon_lat"][1];
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    minMaxLonLat.value = [
      [minX, minY],
      [maxX, maxY],
    ];
  };

  return {
    topologyData,
    setTopologyData,
    isGetResults,
    resultsKey,
    results,
    traceUpDownSteam,
    minMaxLonLat,
  };
});
