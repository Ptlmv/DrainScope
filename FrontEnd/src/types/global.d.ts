export { }; // 确保这是一个模块

declare global {
  interface GeoDataType {
    nodes: GeoJSON.FeatureCollection;
    links: GeoJSON.FeatureCollection;
    subcatchments: GeoJSON.FeatureCollection;
    subnodes: GeoJSON.FeatureCollection;
    ditches: GeoJSON.FeatureCollection;
  }

  interface FamilyDataType
    extends Array<{
      nodes: string[];
      links: string[];
      sources: string[];
    }> { }

  interface TopologyDataType {
    nodes: {
      [key: string]: {
        type: string;
        lon_lat: number[];
        depth?: number;
        in_link: string[];
        out_link: string[];
        subcatchment: string[];
      };
    };
    links: {
      [key: string]: {
        type: string;
        from_node: string;
        to_node: string;
        width?: number;
      };
    };
    subcatchments: {
      [key: string]: {
        outlet: string;
        lon_lat: number[];
      };
    };
  }


  interface EventDataType {
    begin_end: string[];
    time_series: string[];
    subs: {
      [key: string]: {
        runoff: { value: number[]; max_value: number; min_value: number };
      };
    };
    links: {
      [key: string]: {
        width: { value: number[]; max_value: number; min_value: number };
        flow: { value: number[]; max_value: number; min_value: number };
      };
    };
    nodes: {
      [key: string]: {
        depth: { value: number[]; max_value: number; min_value: number };
        lateral_inflow: {
          value: number[];
          max_value: number;
          min_value: number;
        };
        total_inflow: { value: number[]; max_value: number; min_value: number };
        total_outflow: {
          value: number[];
          max_value: number;
          min_value: number;
        };
      };
    };
  }

  // interface TraceResultType {
  //   nodes: {
  //     [key: string]: {
  //       depth?: number;
  //       per_depth?: number;
  //       per_total_inflow: number;
  //       per_total_outflow: number;
  //       lon_lat: number[];
  //     };
  //   };
  //   links: {
  //     [key: string]: {
  //       depth?: number;
  //       per_depth?: number;
  //       flow: number;
  //       per_inflow: number;
  //       per_outflow: number;
  //       lon_lat: number[][];
  //     };
  //   };
  //   subcatchments: {
  //     [key: string]: {
  //       outlet: string;
  //       runoff: number;
  //       per_inflow: number;
  //       lon_lat: number[];
  //     };
  //   };
  // }
  interface TraceResultType {
    nodes: {
      [key: string]: {
        total_inflow_value?: number;
        total_outflow_value?: number;
        lon_lat: number[];
      };
    };
    links: {
      [key: string]: {
        flow_value: number;
        from_node: string;
        to_node: string;
      };
    };
    subcatchments: {
      [key: string]: {
        outlet: string;
        flow_value: number;
        lon_lat: number[];
      };
    };
  }

  interface simulateResponse {
    links: { [key: string]: number };
    nodes: { [key: string]: number };
    subcatchments: { [key: string]: number };
  }
}