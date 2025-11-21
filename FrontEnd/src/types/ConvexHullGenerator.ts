import L from 'leaflet';

// ConvexHullGenerator.ts
export class ConvexHullGenerator {
  private hullPadding: number;

  constructor(hullPadding: number = 0.0005) {
    this.hullPadding = hullPadding;
  }

  // Vector operations
  private vecFrom(p0: Point, p1: Point): Point {
    return { lat: p1.lat - p0.lat, lng: p1.lng - p0.lng };
  }

  private vecScale(v: Point, scale: number): Point {
    return { lat: scale * v.lat, lng: scale * v.lng };
  }

  private vecSum(pv1: Point, pv2: Point): Point {
    return { lat: pv1.lat + pv2.lat, lng: pv1.lng + pv2.lng };
  }

  private vecUnit(v: Point): Point {
    const norm = Math.sqrt(v.lat * v.lat + v.lng * v.lng);
    // 添加最小阈值防止除以零
    const safeNorm = Math.max(norm, 0.0000001);
    return this.vecScale(v, 1 / safeNorm);
  }

  private vecScaleTo(v: Point, length: number): Point {
    return this.vecScale(this.vecUnit(v), length);
  }

  private unitNormal(pv0: Point, p1?: Point): Point {
    if (p1) pv0 = this.vecFrom(pv0, p1);
    const normalVec = { lat: -pv0.lng, lng: pv0.lat };
    return this.vecUnit(normalVec);
  }

  // 修改后的平滑凸包生成方法
  public generateSmoothHull(polyPoints: Point[]): Point[] {
    const pointCount = polyPoints.length;

    // 处理特殊情况
    if (!polyPoints || pointCount < 1) return [];
    if (pointCount === 1) return this.generateSmoothHull1(polyPoints);
    if (pointCount === 2) return this.generateSmoothHull2(polyPoints);

    // 计算每个点的外法线向量
    const hullPoints = polyPoints.map((point, index) => {
      const pPrev = polyPoints[(index - 1 + pointCount) % pointCount];
      const pNext = polyPoints[(index + 1) % pointCount];
      
      // 计算两条边向量
      const edge1 = this.vecFrom(pPrev, point);
      const edge2 = this.vecFrom(point, pNext);
      
      // 计算两条边的单位法线向量（指向外部）
      const normal1 = this.unitNormal(edge1);
      const normal2 = this.unitNormal(edge2);
      
      // 计算平均法线向量
      const avgNormal = this.vecUnit(this.vecSum(normal1, normal2));
      
      return {
        original: point,
        normal: avgNormal
      };
    });

    // 向外扩展点
    const expandedPoints = hullPoints.map(hullPoint => {
      return this.vecSum(
        hullPoint.original, 
        this.vecScale(hullPoint.normal, this.hullPadding)
      );
    });

    // 创建平滑曲线 - 使用Catmull-Rom插值
    const smoothedPoints: Point[] = [];
    const segments = 20; // 每段之间的插值点数
    
    // 添加插值点使曲线更平滑
    for (let i = 0; i < expandedPoints.length; i++) {
      const p0 = expandedPoints[(i - 1 + expandedPoints.length) % expandedPoints.length];
      const p1 = expandedPoints[i];
      const p2 = expandedPoints[(i + 1) % expandedPoints.length];
      const p3 = expandedPoints[(i + 2) % expandedPoints.length];
      
      // 添加当前点
      smoothedPoints.push(p1);
      
      // 在当前点和下一个点之间添加插值点
      for (let j = 1; j <= segments; j++) {
        const t = j / (segments + 1);
        const lat = this.catmullRom(t, p0.lat, p1.lat, p2.lat, p3.lat);
        const lng = this.catmullRom(t, p0.lng, p1.lng, p2.lng, p3.lng);
        smoothedPoints.push({ lat, lng });
      }
    }
    
    // 闭合多边形
    smoothedPoints.push(smoothedPoints[0]);
    
    return smoothedPoints;
  }

  // 确保法线指向外部的辅助方法
  private ensureOutwardNormal(p: Point, normal: Point, polyPoints: Point[]): Point {
    // 测试法线方向是否正确
    const testPoint = this.vecSum(p, this.vecScale(normal, this.hullPadding/10));
    
    // 检查测试点是否在多边形内部
    if (this.isPointInPolygon(testPoint, polyPoints)) {
      // 如果在内部，则反转法线
      return this.vecScale(normal, -1);
    }
    return normal;
  }

  // 判断点是否在多边形内部的射线法
  private isPointInPolygon(point: Point, polygon: Point[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].lng, yi = polygon[i].lat;
      const xj = polygon[j].lng, yj = polygon[j].lat;
      
      const intersect = ((yi > point.lat) !== (yj > point.lat))
        && (point.lng < (xj - xi) * (point.lat - yi) / (yj - yi) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }
  // Catmull-Rom interpolation
  private catmullRom(t: number, p0: number, p1: number, p2: number, p3: number): number {
    const v0 = (p2 - p0) / 2;
    const v1 = (p3 - p1) / 2;
    const t2 = t * t;
    const t3 = t * t2;
    return (2 * p1 - 2 * p2 + v0 + v1) * t3 + 
           (-3 * p1 + 3 * p2 - 2 * v0 - v1) * t2 + 
           v0 * t + p1;
  }

  private generateSmoothHull1(polyPoints: Point[]): Point[] {
    // Returns points for a circular hull around a single point
    const center = polyPoints[0];
    const points: Point[] = [];
    const segments = 16; // Increased segments for smoother circle
    
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      points.push({
        lat: center.lat + this.hullPadding * Math.sin(angle),
        lng: center.lng + this.hullPadding * Math.cos(angle)
      });
    }
    
    return points;
  }

  private generateSmoothHull2(polyPoints: Point[]): Point[] {
    // Returns points for a rounded hull around two points
    const v = this.vecFrom(polyPoints[0], polyPoints[1]);
    const extensionVec = this.vecScaleTo(v, this.hullPadding);

    const extension0 = this.vecSum(polyPoints[0], this.vecScale(extensionVec, -1));
    const extension1 = this.vecSum(polyPoints[1], extensionVec);

    const tangentHalfLength = 1.2 * this.hullPadding;
    const controlDelta = this.vecScaleTo(this.unitNormal(v), tangentHalfLength);
    const invControlDelta = this.vecScale(controlDelta, -1);

    const control0 = this.vecSum(extension0, invControlDelta);
    const control1 = this.vecSum(extension1, invControlDelta);
    const control3 = this.vecSum(extension0, controlDelta);

    // Create a smooth curve using more points
    const points: Point[] = [];
    const segments = 8;
    
    // First curve (extension0 to extension1)
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const lat = this.quadraticBezier(t, extension0.lat, control0.lat, extension1.lat);
      const lng = this.quadraticBezier(t, extension0.lng, control0.lng, extension1.lng);
      points.push({ lat, lng });
    }
    
    // Second curve (extension1 back to extension0)
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const lat = this.quadraticBezier(t, extension1.lat, control3.lat, extension0.lat);
      const lng = this.quadraticBezier(t, extension1.lng, control3.lng, extension0.lng);
      points.push({ lat, lng });
    }
    
    return points;
  }

  // Quadratic Bezier curve
  private quadraticBezier(t: number, p0: number, p1: number, p2: number): number {
    const mt = 1 - t;
    return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
  }

  // Basic convex hull algorithm (Graham scan)
  public computeConvexHull(points: Point[]): Point[] {
    if (points.length < 3) return points.slice();

    // Find the point with the lowest latitude (and longitude if tie)
    const p0 = points.reduce((prev, curr) => {
      if (curr.lat < prev.lat || (curr.lat === prev.lat && curr.lng < prev.lng)) {
        return curr;
      }
      return prev;
    });

    // Sort by polar angle
    points.sort((p1, p2) => {
      const angle1 = Math.atan2(p1.lat - p0.lat, p1.lng - p0.lng);
      const angle2 = Math.atan2(p2.lat - p0.lat, p2.lng - p0.lng);

      if (angle1 === angle2) {
        const dist1 = Math.pow(p1.lat - p0.lat, 2) + Math.pow(p1.lng - p0.lng, 2);
        const dist2 = Math.pow(p2.lat - p0.lat, 2) + Math.pow(p2.lng - p0.lng, 2);
        return dist1 - dist2;
      }

      return angle1 - angle2;
    });

    const hull: Point[] = [p0, points[1]];
    for (let i = 2; i < points.length; i++) {
      let top = hull.pop();
      while (hull.length > 0 && this.crossProduct(hull[hull.length - 1], top!, points[i]) <= 0) {
        top = hull.pop();
      }
      hull.push(top!);
      hull.push(points[i]);
    }

    return hull;
  }

  private crossProduct(p0: Point, p1: Point, p2: Point): number {
    return (p1.lng - p0.lng) * (p2.lat - p0.lat) - (p2.lng - p0.lng) * (p1.lat - p0.lat);
  }
}

interface Point {
  lat: number;
  lng: number;
}