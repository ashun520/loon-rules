/**
 * @function 酷安广告
 * @date 2023-11-15 17:20:00
 * @quote RuCu6
 * @note 2026-12-04 修正：/main/init 只剔除开屏广告(945)，不再动首页Tab(6390)与热门搜索(944)，
 *       避免新版酷安拿不到首页Tab配置导致一直转圈；全程 try/catch，异常时原样放行。
 */

const url = $request.url;
const raw = $response.body;

if (!raw) {
  $done({});
} else {
  try {
    let obj = JSON.parse(raw);

    if (url.includes("/feed/detail")) {
      if (obj.data?.hotReplyRows?.length > 0) {
        obj.data.hotReplyRows = obj.data.hotReplyRows.filter((item) => item?.id);
      }
      if (obj.data?.topReplyRows?.length > 0) {
        obj.data.topReplyRows = obj.data.topReplyRows.filter((item) => item?.id);
      }
      const item = ["detailSponsorCard", "include_goods", "include_goods_ids"];
      for (let i of item) {
        if (obj.data?.[i]) {
          obj.data[i] = [];
        }
      }
    } else if (url.includes("/feed/replyList")) {
      if (obj.data?.length > 0) {
        obj.data = obj.data.filter((item) => item?.id);
      }
    } else if (url.includes("/main/dataList")) {
      if (obj.data?.length > 0) {
        obj.data = obj.data.filter((item) => !(item?.entityTemplate === "sponsorCard" || item?.title === "精选配件"));
      }
    } else if (url.includes("/main/indexV8")) {
      if (obj.data?.length > 0) {
        obj.data = obj.data.filter(
          (item) =>
            !(
              item?.entityTemplate === "sponsorCard" ||
              item?.entityId === 8639 ||
              item?.entityId === 29349 ||
              item?.entityId === 33006 ||
              item?.entityId === 32557 ||
              item?.title?.includes("值得买") ||
              item?.title?.includes("红包")
            )
        );
      }
    } else if (url.includes("/main/init")) {
      // 只剔除 945(开屏广告)；944(热门搜索)、6390(首页Tab) 属于页面结构配置，删了会导致首页渲染失败
      if (obj.data?.length > 0) {
        obj.data = obj.data.filter((item) => item?.entityId !== 945);
      }
    } else if (url.includes("/page/dataList")) {
      if (obj.data?.length > 0) {
        obj.data = obj.data.filter(
          (item) =>
            !(item?.title === "酷安热搜" || item?.entityTemplate === "imageScaleCard" || item?.entityTemplate === "sponsorCard")
        );
      }
    }

    $done({ body: JSON.stringify(obj) });
  } catch (e) {
    $done({ body: raw });
  }
}
