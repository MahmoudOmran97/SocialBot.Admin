var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHttpClient("api", c => c.BaseAddress = new Uri(builder.Configuration["ApiUrl"]!.TrimEnd('/') + "/"))
    .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { UseCookies = false, AllowAutoRedirect = false });
var app = builder.Build();

app.UseHttpsRedirection();
app.UseDefaultFiles();
app.UseStaticFiles();

// كل طلبات اللوحة تعدى من هنا للـ API (من غير CORS)
app.MapMethods("/api/panel/{**path}", ["GET", "POST"], async (string path, HttpContext ctx, IHttpClientFactory factory) =>
{
    if (path.Contains("..")) { ctx.Response.StatusCode = 400; return; }

    using var request = new HttpRequestMessage(new HttpMethod(ctx.Request.Method), "api/panel/" + path);
    if (HttpMethods.IsPost(ctx.Request.Method))
    {
        request.Content = new StreamContent(ctx.Request.Body);
        request.Content.Headers.TryAddWithoutValidation("Content-Type", ctx.Request.ContentType);
    }
    foreach (var name in new[] { "Cookie", "X-Panel" })
        if (ctx.Request.Headers.TryGetValue(name, out var value))
            request.Headers.TryAddWithoutValidation(name, value.ToArray());
    request.Headers.Add("X-Proxy-Key", app.Configuration["ProxyKey"]);
    request.Headers.Add("X-Client-IP", ctx.Connection.RemoteIpAddress?.ToString() ?? "");

    using var response = await factory.CreateClient("api").SendAsync(request, ctx.RequestAborted);
    ctx.Response.StatusCode = (int)response.StatusCode;
    if (response.Headers.TryGetValues("Set-Cookie", out var cookies))
        ctx.Response.Headers.SetCookie = cookies.ToArray();
    ctx.Response.ContentType = response.Content.Headers.ContentType?.ToString();
    await response.Content.CopyToAsync(ctx.Response.Body, ctx.RequestAborted);
});

app.Run();
