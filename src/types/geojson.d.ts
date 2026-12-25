declare module "*.geojson" {
  const value: {
    features: Array<{
      geometry: {
        coordinates: number[][][];
      };
      properties: {
        slug: string;
        name_en: string;
        name_bn: string;
      };
    }>;
  };
  export default value;
}
