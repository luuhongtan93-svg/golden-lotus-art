/* Golden Lotus Art - Supabase + Shopping Cart */

// ===============================
// KẾT NỐI SUPABASE
// ===============================

async function fetchSupabaseCatalog() {

    const url =
        "https://qpxvxblpchxcwdqrpgvs.supabase.co";

    const key =
        "sb_publishable_Fmd96fZfqU8O_0ZPPXjrQw_Wanm18ZL";

    const response = await fetch(
        url +
        "/rest/v1/products?select=*&status=eq.active",
        {
            headers: {
                apikey: key,
                Authorization: "Bearer " + key
            },
            cache: "no-store"
        }
    );

    if (!response.ok) {
        throw new Error(
            "Supabase HTTP " +
            response.status +
            ": " +
            await response.text()
        );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
        throw new Error(
            "Dữ liệu sản phẩm không hợp lệ"
        );
    }

    return data.map(p => ({
        ...p,

        image:
            p.image_url ||
            p.image ||
            (
                Array.isArray(p.images)
                    ? p.images[0]
                    : ""
            ) ||
            ""
    }));
}

// Cho phép trang Shop lấy sản phẩm
window.getGoldenCatalog =
    fetchSupabaseCatalog;


// ===============================
// GIỎ HÀNG
// ===============================

(() => {

    "use strict";

    const KEY = "goldenCartV2";

    let catalogPromise = null;

    // Định dạng tiền USD
    const money = n =>
        new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD"
        }).format(n);

    // Lấy tồn kho
    const stockOf = p =>
        Math.max(
            0,
            Math.floor(
                Number(
                    p.stock ??
                    p.quantity ??
                    0
                )
            )
        );

    // Đọc giỏ hàng
    function read() {

        try {

            const data = JSON.parse(
                localStorage.getItem(KEY) || "[]"
            );

            return Array.isArray(data)
                ? data.filter(
                    x =>
                        x &&
                        x.key &&
                        Number.isInteger(x.qty) &&
                        x.qty > 0
                )
                : [];

        } catch (_) {

            return [];
        }
    }

    // Lưu giỏ hàng
    function write(items) {

        try {

            localStorage.setItem(
                KEY,
                JSON.stringify(items)
            );

            updateBadge();

            return true;

        } catch (_) {

            return false;
        }
    }

    // Cập nhật số lượng trên header
    function updateBadge() {

        const count = read().reduce(
            (sum, item) =>
                sum + item.qty,
            0
        );

        document
            .querySelectorAll("#cart-count")
            .forEach(el => {
                el.textContent = count;
            });
    }

    // Lấy danh sách sản phẩm từ Supabase
    async function getCatalog() {

        if (catalogPromise) {
            return catalogPromise;
        }

        catalogPromise =
            window.getGoldenCatalog()
                .catch(error => {

                    console.error(
                        "Không tải được sản phẩm:",
                        error
                    );

                    catalogPromise = null;

                    return null;
                });

        return catalogPromise;
    }

    // Tạo mã sản phẩm và biến thể
    const variantKey = (id, variants) =>
        JSON.stringify([
            String(id),

            variants.map(v => [
                v.name,
                v.value
            ])
        ]);

    // ===============================
    // THÊM VÀO GIỎ HÀNG
    // ===============================

    function add(product, variants = []) {

        if (
            !product ||
            product.id == null ||
            !Number.isFinite(
                Number(product.price)
            ) ||
            Number(product.price) < 0
        ) {

            return {
                ok: false,
                message:
                    "This product cannot be added to your cart."
            };
        }

        const stock = stockOf(product);

        const items = read();

        const key = variantKey(
            product.id,
            variants
        );

        const item = items.find(
            x => x.key === key
        );

        const totalQty = items
            .filter(
                x =>
                    String(x.id) ===
                    String(product.id)
            )
            .reduce(
                (n, x) => n + x.qty,
                0
            );

        // Kiểm tra tồn kho
        if (totalQty >= stock) {

            return {
                ok: false,
                message:
                    "Sorry, no more items are available."
            };
        }

        const image =
            product.image ||
            product.image_url ||
            product.images?.[0] ||
            "";

        if (item) {

            item.qty++;

            item.price =
                Number(product.price);

            item.stock = stock;

            item.name = product.name;

            item.image =
                image.startsWith("data:")
                    ? ""
                    : image;

        } else {

            items.push({

                key: key,

                id: String(product.id),

                name: String(
                    product.name ||
                    "Handmade product"
                ),

                price:
                    Number(product.price),

                stock: stock,

                qty: 1,

                image:
                    image.startsWith("data:")
                        ? ""
                        : image,

                variants: variants

            });
        }

        if (!write(items)) {

            return {
                ok: false,
                message:
                    "Could not save your cart."
            };
        }

        return {
            ok: true,
            message: "Added to cart!"
        };
    }

    // ===============================
    // TĂNG GIẢM SỐ LƯỢNG
    // ===============================

    function change(key, delta) {

        const items = read();

        const item = items.find(
            x => x.key === key
        );

        if (!item) {
            return false;
        }

        const total = items
            .filter(
                x => x.id === item.id
            )
            .reduce(
                (n, x) => n + x.qty,
                0
            );

        if (
            delta > 0 &&
            total >= item.stock
        ) {
            return false;
        }

        item.qty += delta;

        return write(
            items.filter(
                x => x.qty > 0
            )
        );
    }

    // Xóa sản phẩm
    function remove(key) {

        return write(
            read().filter(
                x => x.key !== key
            )
        );
    }

    // Tạo phần tử HTML an toàn
    function element(tag, cls, text) {

        const el =
            document.createElement(tag);

        if (cls) {
            el.className = cls;
        }

        if (text != null) {
            el.textContent = text;
        }

        return el;
    }

    // Tạo nút
    function cartButton(
        text,
        aria,
        action
    ) {

        const b = element(
            "button",
            "",
            text
        );

        b.type = "button";

        b.setAttribute(
            "aria-label",
            aria
        );

        b.addEventListener(
            "click",
            action
        );

        return b;
    }

    // ===============================
    // HIỂN THỊ GIỎ HÀNG
    // ===============================

    async function renderCart() {

        const root =
            document.getElementById(
                "cart-items"
            );

        if (!root) {
            return;
        }

        const products =
            await getCatalog();

        if (!products) {

            const feedback =
                document.getElementById(
                    "cart-feedback"
                );

            if (feedback) {
                feedback.textContent =
                    "Unable to load product details.";
            }

            return;
        }

        const items = read();

        // Đồng bộ sản phẩm từ Supabase
        const current = items.map(item => {

            const product = products.find(
                p =>
                    String(p.id) === item.id
            );

            if (
                !product ||
                (
                    product.status &&
                    product.status !== "active"
                )
            ) {
                return null;
            }

            return {

                ...item,

                name:
                    product.name ||
                    item.name,

                price:
                    Number(product.price),

                stock:
                    stockOf(product),

                image:
                    product.image ||
                    product.image_url ||
                    product.images?.[0] ||
                    item.image

            };

        }).filter(
            x =>
                x &&
                Number.isFinite(x.price) &&
                x.price >= 0
        );

        root.replaceChildren();

        let subtotal = 0;

        const totals = {};

        const quantities = {};

        current.forEach(item => {

            const already =
                totals[item.id] || 0;

            const qty = Math.min(

                item.qty,

                Math.max(
                    0,
                    item.stock - already
                )
            );

            totals[item.id] =
                already + qty;

            quantities[item.key] = qty;

            subtotal +=
                Math.round(
                    item.price * 100
                ) * qty;

            // Khung sản phẩm
            const row = element(
                "article",
                "cart-item"
            );

            // Hình ảnh
            if (item.image) {

                const img = element(
                    "img",
                    "cart-image"
                );

                img.src = item.image;

                img.alt = item.name;

                row.append(img);
            }

            // Thông tin
            const details = element(
                "div",
                "cart-details"
            );

            details.append(
                element(
                    "h3",
                    "",
                    item.name
                )
            );

            // Biến thể sản phẩm
            if (item.variants?.length) {

                details.append(

                    element(
                        "p",
                        "",
                        item.variants
                            .map(
                                v =>
                                    `${v.name}: ${v.value}`
                            )
                            .join(" / ")
                    )
                );
            }

            // Giá
            details.append(

                element(
                    "strong",
                    "",
                    money(item.price)
                )
            );

            // Nút tăng giảm
            const controls = element(
                "div",
                "cart-controls"
            );

            const minus = cartButton(

                "−",

                "Decrease quantity",

                () => {

                    if (
                        change(item.key, -1)
                    ) {
                        renderCart();
                    }
                }
            );

            const plus = cartButton(

                "+",

                "Increase quantity",

                () => {

                    if (
                        change(item.key, 1)
                    ) {

                        renderCart();

                    } else {

                        const feedback =
                            document.getElementById(
                                "cart-feedback"
                            );

                        if (feedback) {
                            feedback.textContent =
                                "No more items are available.";
                        }
                    }
                }
            );

            // Không vượt tồn kho
            plus.disabled =
                items
                    .filter(
                        x => x.id === item.id
                    )
                    .reduce(
                        (n, x) =>
                            n + x.qty,
                        0
                    ) >= item.stock;

            controls.append(

                minus,

                element(
                    "span",
                    "",
                    String(qty)
                ),

                plus
            );

            // Nút xóa
            const removeBtn = cartButton(

                "Remove",

                "Remove " + item.name,

                () => {

                    if (remove(item.key)) {
                        renderCart();
                    }
                }
            );

            removeBtn.className =
                "remove-btn";

            details.append(

                controls,

                removeBtn,

                element(
                    "p",
                    "",
                    "Item total: " +
                    money(item.price * qty)
                )
            );

            row.append(details);

            root.append(row);
        });

        // Giỏ hàng trống
        if (!current.length) {

            root.append(

                element(
                    "p",
                    "",
                    "Your cart is empty."
                )
            );
        }

        // Tổng tiền
        const subtotalEl =
            document.getElementById(
                "cart-subtotal"
            );

        const totalEl =
            document.getElementById(
                "cart-total"
            );

        if (subtotalEl) {

            subtotalEl.textContent =
                money(subtotal / 100);
        }

        if (totalEl) {

            totalEl.textContent =
                money(subtotal / 100);
        }

        // Đồng bộ tồn kho
        const normalized =
            current.map(item => ({

                ...item,

                qty:
                    quantities[item.key] || 0

            }))
            .filter(x => x.qty > 0);

        if (

            JSON.stringify(
                normalized.map(x => [
                    x.key,
                    x.qty,
                    x.price
                ])
            ) !==

            JSON.stringify(
                items.map(x => [
                    x.key,
                    x.qty,
                    x.price
                ])
            )

        ) {

            write(

                normalized.map(x => ({

                    ...x,

                    image:
                        x.image?.startsWith("data:")
                            ? ""
                            : x.image

                }))
            );

        } else {

            updateBadge();
        }
    }

    // ===============================
    // KẾT NỐI VỚI WEBSITE
    // ===============================

    window.GoldenCart = {

        add: add,

        updateBadge: updateBadge
    };

    // Khi tải trang
    document.addEventListener(

        "DOMContentLoaded",

        () => {

            updateBadge();

            renderCart();
        }
    );

    // Khi quay lại trang
    window.addEventListener(

        "pageshow",

        () => {

            updateBadge();

            if (
                document.getElementById(
                    "cart-items"
                )
            ) {

                catalogPromise = null;

                renderCart();
            }
        }
    );

    // Đồng bộ giữa các tab
    window.addEventListener(

        "storage",

        e => {

            if (e.key === KEY) {

                updateBadge();

                renderCart();
            }
        }
    );

})();