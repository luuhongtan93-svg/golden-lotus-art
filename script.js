/* Golden Lotus Art – Shopping Cart */

(() => {
    "use strict";

    const KEY = "goldenCartV2";
    const catalogKey = "goldenProducts";

    let catalog = null;
    let catalogPromise = null;

    // Định dạng tiền USD
    const money = n =>
        new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD"
        }).format(n);

    // Lấy số lượng tồn kho
    const stockOf = p =>
        Math.max(
            0,
            Math.floor(Number(p.stock ?? p.quantity ?? 0))
        );

    // Đọc giỏ hàng
    function read() {
        try {
            const data = JSON.parse(
                localStorage.getItem(KEY) || "[]"
            );

            return Array.isArray(data)
                ? data.filter(
                    x => x &&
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

    // Cập nhật số lượng trên biểu tượng giỏ hàng
    function updateBadge() {
        const count = read().reduce(
            (sum, item) => sum + item.qty,
            0
        );

        document.querySelectorAll("#cart-count")
            .forEach(el => {
                el.textContent = count;
            });
    }

    // Lấy dữ liệu sản phẩm
    async function getCatalog() {

        if (catalogPromise) {
            return catalogPromise;
        }

        catalogPromise = (async () => {

            try {
                const response = await fetch(
                    "products.json",
                    { cache: "no-store" }
                );

                if (!response.ok) {
                    throw new Error();
                }

                const data = await response.json();

                if (!Array.isArray(data)) {
                    throw new Error();
                }

                return data;

            } catch (_) {

                try {
                    const data = JSON.parse(
                        localStorage.getItem(catalogKey) || "[]"
                    );

                    return Array.isArray(data)
                        ? data
                        : [];

                } catch (_) {
                    return null;
                }
            }

        })();

        catalog = await catalogPromise;

        return catalog;
    }

    // Tạo mã sản phẩm theo biến thể
    const variantKey = (id, variants) =>
        JSON.stringify([
            String(id),
            variants.map(v => [v.name, v.value])
        ]);

    // Thêm sản phẩm vào giỏ hàng
    function add(product, variants = []) {

        if (
            !product ||
            product.id == null ||
            !Number.isFinite(Number(product.price)) ||
            Number(product.price) < 0
        ) {
            return {
                ok: false,
                message: "This product cannot be added to your cart."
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

        // Tổng số lượng của tất cả biến thể
        const totalQty = items
            .filter(
                x => String(x.id) === String(product.id)
            )
            .reduce(
                (n, x) => n + x.qty,
                0
            );

        // Kiểm tra tồn kho
        if (totalQty >= stock) {
            return {
                ok: false,
                message: "Sorry, no more items are available."
            };
        }

        const image =
            product.image ||
            product.images?.[0] ||
            "";

        if (item) {

            item.qty++;

            item.price = Number(product.price);
            item.stock = stock;
            item.name = product.name;

            item.image = image.startsWith("data:")
                ? ""
                : image;

        } else {

            items.push({

                key: key,

                id: String(product.id),

                name: String(
                    product.name || "Handmade product"
                ),

                price: Number(product.price),

                stock: stock,

                qty: 1,

                image: image.startsWith("data:")
                    ? ""
                    : image,

                variants: variants

            });
        }

        if (!write(items)) {
            return {
                ok: false,
                message: "Could not save your cart."
            };
        }

        return {
            ok: true,
            message: "Added to cart!"
        };
    }

    // Thay đổi số lượng sản phẩm
    function change(key, delta) {

        const items = read();

        const item = items.find(
            x => x.key === key
        );

        if (!item) {
            return false;
        }

        const total = items
            .filter(x => x.id === item.id)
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
            items.filter(x => x.qty > 0)
        );
    }

    // Xóa sản phẩm khỏi giỏ hàng
    function remove(key) {

        return write(
            read().filter(
                x => x.key !== key
            )
        );
    }

    // Tạo phần tử HTML
    function element(tag, cls, text) {

        const el = document.createElement(tag);

        if (cls) {
            el.className = cls;
        }

        if (text != null) {
            el.textContent = text;
        }

        return el;
    }

    // Tạo nút trong giỏ hàng
    function cartButton(text, aria, action) {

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

    // Hiển thị giỏ hàng
    async function renderCart() {

        const root =
            document.getElementById("cart-items");

        if (!root) {
            return;
        }

        const products = await getCatalog();

        if (!products) {

            const feedback =
                document.getElementById("cart-feedback");

            if (feedback) {
                feedback.textContent =
                    "Unable to load product details.";
            }

            return;
        }

        const items = read();

        // Cập nhật giá và tồn kho mới nhất
        const current = items.map(item => {

            const product = products.find(
                p => String(p.id) === item.id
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

                name: product.name || item.name,

                price: Number(product.price),

                stock: stockOf(product),

                image:
                    product.image ||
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
                Math.round(item.price * 100) *
                qty;

            // Tạo sản phẩm trong giỏ hàng
            const row = element(
                "article",
                "cart-item"
            );

            // Ảnh sản phẩm
            if (item.image) {

                const img = element(
                    "img",
                    "cart-image"
                );

                img.src = item.image;
                img.alt = item.name;

                row.append(img);
            }

            // Thông tin sản phẩm
            const details = element(
                "div",
                "cart-details"
            );

            // Tên sản phẩm
            details.append(
                element("h3", "", item.name)
            );

            // Biến thể
            if (item.variants?.length) {

                details.append(
                    element(
                        "p",
                        "",
                        item.variants
                            .map(
                                v => `${v.name}: ${v.value}`
                            )
                            .join(" / ")
                    )
                );
            }

            // Giá sản phẩm
            details.append(
                element(
                    "strong",
                    "",
                    money(item.price)
                )
            );

            // Nút tăng giảm số lượng
            const controls = element(
                "div",
                "cart-controls"
            );

            // Nút giảm
            const minus = cartButton(

                "−",

                "Decrease quantity",

                () => {

                    if (change(item.key, -1)) {
                        renderCart();
                    }
                }
            );

            // Nút tăng
            const plus = cartButton(

                "+",

                "Increase quantity",

                () => {

                    if (change(item.key, 1)) {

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

            // Không cho tăng vượt tồn kho
            plus.disabled =
                items
                    .filter(
                        x => x.id === item.id
                    )
                    .reduce(
                        (n, x) => n + x.qty,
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

            // Nút xóa sản phẩm
            const removeBtn = cartButton(

                "Remove",

                "Remove " + item.name,

                () => {

                    if (remove(item.key)) {
                        renderCart();
                    }
                }
            );

            removeBtn.className = "remove-btn";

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

        // Đồng bộ lại số lượng với tồn kho
        const normalized = current.map(

            item => ({

                ...item,

                qty: quantities[item.key] || 0

            })

        ).filter(x => x.qty > 0);

        if (

            JSON.stringify(
                normalized.map(
                    x => [
                        x.key,
                        x.qty,
                        x.price
                    ]
                )
            ) !==

            JSON.stringify(
                items.map(
                    x => [
                        x.key,
                        x.qty,
                        x.price
                    ]
                )
            )

        ) {

            write(

                normalized.map(

                    x => ({

                        ...x,

                        image:
                            x.image?.startsWith("data:")
                                ? ""
                                : x.image

                    })

                )

            );

        } else {

            updateBadge();

        }
    }

    // Kết nối trang sản phẩm với giỏ hàng
    window.GoldenCart = {

        add: add,

        updateBadge: updateBadge

    };

    // Chạy khi tải trang
    document.addEventListener(
        "DOMContentLoaded",
        () => {

            updateBadge();

            renderCart();

        }
    );

    // Cập nhật khi quay lại trang
    window.addEventListener(
        "pageshow",
        () => {

            updateBadge();

            if (
                document.getElementById("cart-items")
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