const SUPABASE_URL = "https://voqdfzuhxjaosioffrhd.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_JMo9TWR6IZdvfdEvRREM2A_6ogJ8E98";
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let user = null, profile = null, products = [], cart = [];
const $ = id => document.getElementById(id);

async function loadShop() {
  const { data: s } = await db.from("settings").select("*").eq("id",1).single();
  if (s) {
    $("companyName").textContent = s.company_name;
    $("slogan").textContent = s.slogan;
    if (s.logo_url) { $("logo").src = s.logo_url; $("logo").style.display = "block"; }
  }
  const { data: cats } = await db.from("categories").select("*").order("name");
  $("categories").innerHTML = `<button onclick="filterCat('')">All</button>` +
    (cats||[]).map(c=>`<button onclick="filterCat('${c.id}')">${c.name}</button>`).join("");
  $("pCategory").innerHTML = (cats||[]).map(c=>`<option value="${c.id}">${c.name}</option>`).join("");

  const { data } = await db.from("products").select("*").order("created_at",{ascending:false});
  products = data || [];
  renderProducts(products);
}
function filterCat(id){ renderProducts(id ? products.filter(p=>p.category_id===id) : products); }
function renderProducts(list){
  $("products").innerHTML = list.length ? list.map(p=>`
    <div class="product">
      ${p.image_url ? `<img src="${p.image_url}">` : `<img alt="No photo">`}
      <h3>${p.name}</h3><p>${p.description||""}</p>
      <p class="price">US$${p.price_usd} | ZiG ${p.price_zig}</p>
      <button onclick="addCart('${p.id}')">Add to Cart</button>
    </div>`).join("") : "<p>No products yet.</p>";
}
function addCart(id){
  const p = products.find(x=>x.id===id);
  const found = cart.find(x=>x.id===id);
  found ? found.qty++ : cart.push({...p, qty:1});
  renderCart();
}
function renderCart(){
  $("cartCount").textContent = cart.reduce((a,b)=>a+b.qty,0);
  $("cartItems").innerHTML = cart.map(i=>`<p>${i.name} x ${i.qty} - US$${i.price_usd*i.qty} / ZiG ${i.price_zig*i.qty}</p>`).join("") || "<p>Cart is empty.</p>";
}
$("cartBtn").onclick = () => $("cart").style.display = $("cart").style.display==="none" ? "block" : "none";
$("authBtn").onclick = () => $("auth").style.display = $("auth").style.display==="none" ? "block" : "none";

$("signUpBtn").onclick = async () => {
  const { error } = await db.auth.signUp({
    email: $("email").value, password: $("password").value,
    options:{ data:{ full_name:$("fullName").value, phone:$("phone").value } }
  });
  $("authMsg").textContent = error ? error.message : "Check your email and confirm your account, then sign in.";
};
$("signInBtn").onclick = async () => {
  const { data, error } = await db.auth.signInWithPassword({ email:$("email").value, password:$("password").value });
  if (error) return $("authMsg").textContent = error.message;
  user = data.user; await loadProfile();
};
$("signOutBtn").onclick = async () => { await db.auth.signOut(); location.reload(); };

async function loadProfile(){
  let { data } = await db.from("profiles").select("*").eq("id",user.id).single();
  if (!data) {
    const meta = user.user_metadata || {};
    const res = await db.from("profiles").insert({ id:user.id, full_name:meta.full_name||"", phone:meta.phone||"", role:"buyer" }).select().single();
    data = res.data;
  }
  profile = data;
  $("userInfo").textContent = `Signed in as ${user.email} (${profile?.role||"buyer"})`;
  $("signOutBtn").style.display = "block";
  if (profile?.role === "seller") { $("seller").style.display = "block"; loadOrders(); }
}
async function loadOrders(){
  const { data } = await db.from("orders").select("*").order("created_at",{ascending:false});
  $("orders").innerHTML = (data||[]).map(o=>`<p>${o.customer_name} | ${o.phone} | ${o.currency} ${o.total} | ${o.delivery_type} | ${o.status}</p>`).join("") || "<p>No orders yet.</p>";
}
$("addProductBtn").onclick = async () => {
  let image_url = null;
  const file = $("pImage").files[0];
  if (file) {
    const path = Date.now()+"-"+file.name;
    const up = await db.storage.from("product-images").upload(path,file);
    if (up.error) return alert(up.error.message);
    image_url = db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
  }
  const { error } = await db.from("products").insert({
    name:$("pName").value, description:$("pDesc").value,
    price_usd:$("pUsd").value, price_zig:$("pZig").value,
    category_id:$("pCategory").value, image_url
  });
  alert(error ? error.message : "Product added");
  loadShop();
};
$("checkoutBtn").onclick = async () => {
  if (!user) return $("checkoutMsg").textContent = "Please sign in as buyer first.";
  if (!cart.length) return $("checkoutMsg").textContent = "Cart is empty.";
  const currency = $("currency").value;
  const total = cart.reduce((a,i)=>a + i.qty*(currency==="USD"?i.price_usd:i.price_zig),0);
  const { data: order, error } = await db.from("orders").insert({
    buyer_id:user.id, customer_name:profile?.full_name||user.email, phone:profile?.phone||"",
    email:user.email, delivery_type:$("deliveryType").value,
    delivery_address:$("deliveryAddress").value, currency, total, status:"pending"
  }).select().single();
  if (error) return $("checkoutMsg").textContent = error.message;
  await db.from("order_items").insert(cart.map(i=>({
    order_id:order.id, product_id:i.id, product_name:i.name, quantity:i.qty,
    price: currency==="USD"?i.price_usd:i.price_zig
  })));
  $("checkoutMsg").textContent = "Order saved. Paynow EcoCash will be connected in Phase 4.";
  cart = []; renderCart();
};

db.auth.getSession().then(async ({data})=>{
  if (data.session) { user = data.session.user; await loadProfile(); }
});
loadShop(); renderCart();
