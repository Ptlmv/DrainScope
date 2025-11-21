export { }; // 确保这是一个模块

// 定义桑基图的数据结构
declare global {
    interface SankeyNode {
    name: string;
    index: number;
    type: string;
    isBackwardTaget: boolean;
    }
    interface SankeyLink {
    name: string;
    source: number;
    target: number;
    value: number;
    type: string;
    }
    interface SankeyData {
    nodes: SankeyNode[];
    links: SankeyLink[];
    }
}